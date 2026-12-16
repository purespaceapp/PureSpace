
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

const ALLOWED_FOLDERS = [
  "client-payments",
  "cleaner-payments",
  "company-expenses",
  "general",
];

export async function POST(request: Request) {
  try {
    // Verify the authenticated office session.
    const session = await requireOfficeSession();

    if (!session) {
      return NextResponse.json(
        {
          success: false,
          error: "Unauthorized. Please sign in again.",
        },
        { status: 401 }
      );
    }

    // Read uploaded form data.
    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json(
        {
          success: false,
          error: "Please select a valid file.",
        },
        { status: 400 }
      );
    }

    // Validate file type.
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

    // Validate file size.
    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        {
          success: false,
          error: "Maximum file size is 10 MB.",
        },
        { status: 400 }
      );
    }

    // Validate destination folder.
    const folderValue = String(
      formData.get("folder") || "general"
    );

    if (!ALLOWED_FOLDERS.includes(folderValue)) {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid upload folder.",
        },
        { status: 400 }
      );
    }

    // Generate a unique storage filename.
    const fileName = `${randomUUID()}.${extension}`;
    const storagePath = `${folderValue}/${fileName}`;

    // Convert the uploaded file into a Buffer.
    const buffer = Buffer.from(
      await file.arrayBuffer()
    );

    // Upload using the Supabase service-role client.
    const { data, error: uploadError } =
      await supabaseAdmin.storage
        .from(BUCKET)
        .upload(storagePath, buffer, {
          contentType: file.type,
          upsert: false,
        });

    if (uploadError) {
      console.error(
        "Accounting proof upload error:",
        uploadError
      );

      return NextResponse.json(
        {
          success: false,
          error: `Supabase upload failed: ${uploadError.message}`,
        },
        { status: 500 }
      );
    }

    if (!data?.path) {
      console.error(
        "Accounting proof upload returned no storage path."
      );

      return NextResponse.json(
        {
          success: false,
          error: "The file was uploaded but no storage path was returned.",
        },
        { status: 500 }
      );
    }

    // Return the uploaded file information.
    return NextResponse.json({
      success: true,
      data: {
        path: data.path,
        fileName: file.name,
        size: file.size,
        contentType: file.type,
      },
    });
  } catch (error) {
    console.error(
      "Accounting upload route error:",
      error
    );

    const message =
      error instanceof Error
        ? error.message
        : "Unknown server error.";

    return NextResponse.json(
      {
        success: false,
        error: `Accounting proof upload failed: ${message}`,
      },
      { status: 500 }
    );
  }
}
