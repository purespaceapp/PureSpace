
import { NextResponse } from "next/server";

import {
  getOfficeClientSessionCookieOptions,
} from "@/lib/office-client-auth";

export async function POST() {
  try {
    const cookieOptions = getOfficeClientSessionCookieOptions();

    const response = NextResponse.json({
      success: true,
      message: "Sesión cerrada correctamente.",
    });

    response.cookies.set({
      ...cookieOptions,
      value: "",
      maxAge: 0,
      expires: new Date(0),
    });

    return response;
  } catch (error) {
    console.error("Office Client logout error:", error);

    return NextResponse.json(
      { error: "No fue posible cerrar la sesión." },
      { status: 500 }
    );
  }
}
