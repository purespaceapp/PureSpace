
import { NextResponse } from "next/server";

import { getCurrentOfficeClient } from "@/lib/office-client-current";

export async function GET() {
  try {
    const client = await getCurrentOfficeClient();

    if (!client) {
      return NextResponse.json(
        { authenticated: false, client: null },
        { status: 401 }
      );
    }

    return NextResponse.json({
      authenticated: true,
      client,
    });
  } catch (error) {
    console.error("Office Client profile error:", error);

    return NextResponse.json(
      { error: "No fue posible verificar la sesión." },
      { status: 500 }
    );
  }
}
