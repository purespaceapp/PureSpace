
import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { requireOfficeSession } from "@/lib/auth/authorization";

export async function GET(request: Request) {
  try {
    // Verify that the user has an authorized office session.
    const session = await requireOfficeSession();

    if (!session) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    // Get the private file path from the URL.
    const { searchParams } = new URL(request.url);
    const proofPath = searchParams.get("path");

    if (!proofPath || typeof proofPath !== "string") {
      return NextResponse.json(
        { success: false, error: "Proof path is required." },
        { status: 400 }
      );
    }

    // Prevent paths outside the accounting proof folders.
    const allowedFolders = [
      "client-payments/",
      "cleaner-payments/",
      "company-expenses/",
      "general/",
    ];

    const isAllowed = allowedFolders.some((folder) =>
      proofPath.startsWith(folder)
    );

    if (!isAllowed || proofPath.includes("..")) {
      return NextResponse.json(
        { success: false, error: "Invalid proof path." },
        { status: 400 }
      );
    }

    // Generate a temporary signed URL (5 minutes).
    const { data, error } = await supabaseAdmin.storage
      .from("accounting-proofs")
      .createSignedUrl(proofPath, 300);

    if (error || !data?.signedUrl) {
      console.error("Accounting proof URL error:", error);

      return NextResponse.json(
        { success: false, error: "Could not open this proof." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      data: {
        url: data.signedUrl,
      },
    });
  } catch (error) {
    console.error("Accounting proof route error:", error);

    return NextResponse.json(
      {
        success: false,
        error:
          error instanceof Error
            ? error.message
            : "Could not open accounting proof.",
      },
      { status: 500 }
    );
  }
}
