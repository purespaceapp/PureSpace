
import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { requireOfficeSession } from "@/lib/auth/authorization";

export const runtime = "nodejs";

const BUCKET = "accounting-proofs";
const MAX_FILE_SIZE = 10 * 1024 * 1024;

const ALLOWED_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

export async function POST(request: Request) {
  try {
    const session = await requireOfficeSession();

    if (!session) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json(
        { success: false, error: "Please select a file." },
        { status: 400 }
      );
    }

    const extension = ALLOWED_TYPES[file.type];

    if (!extension) {
      return NextResponse.json(
        {
          success: false,
          error: "Only JPG, PNG, WEBP and PDF files are allowed.",
        },
        { status: 400 }
      );
    }

    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        {
          success: false,
          error: "Maximum file size is 10 MB.",
        },
        { status: 400 }
      );
    }

    const folderValue = String(
      formData.get("folder") || "general"
    );

    const allowedFolders = [
      "client-payments",
      "cleaner-payments",
      "company-expenses",
      "general",
    ];

    const folder = allowedFolders.includes(folderValue)
      ? folderValue
      : null;

    if (!folder) {
      return NextResponse.json(
        { success: false, error: "Invalid upload folder." },
        { status: 400 }
      );
    }

    const fileName = `${randomUUID()}.${extension}`;
    const storagePath = `${folder}/${fileName}`;

    const buffer = Buffer.from(await file.arrayBuffer());

    const { error: uploadError } = await supabaseAdmin.storage
      .from(BUCKET)
      .upload(storagePath, buffer, {
        contentType: file.type,
        upsert: false,
      });

    if (uploadError) {
      console.error("Accounting proof upload error:", uploadError);

      return NextResponse.json(
        {
          success: false,
          error: "Unable to upload proof.",
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      data: {
        path: storagePath,
        fileName: file.name,
        size: file.size,
        contentType: file.type,
      },
    });
  } catch (error) {
    console.error("Accounting upload error:", error);

    return NextResponse.json(
      {
        success: false,
        error: "Accounting proof upload failed.",
      },
      { status: 500 }
    );
  }
}
