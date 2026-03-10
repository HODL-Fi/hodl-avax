// middleware.ts
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const userId = request.cookies.get("hodl-userId"); // User authentication check

  // 1️⃣ Prevent logged-in users from visiting /auth or /onboarding
  if (userId && (pathname.startsWith("/auth") || pathname.startsWith("/onboarding"))) {
    return NextResponse.redirect(new URL("/home", request.url));
  }

  // 2️⃣ Handle splash / onboarding redirect for first-time visitors
  if (pathname === "/") {
    const hasVisited = request.cookies.get("has_visited");

    if (hasVisited) {
      return NextResponse.redirect(new URL("/onboarding", request.url));
    }
    return NextResponse.next();
  }

  // 3️⃣ List of protected routes
  const protectedRoutes = [
    "/borrow",
    "/coming-soon",
    "/dev",
    "/earn",
    "/home",
    "/notifications",
    "/repayments",
    "/settings",
    "/vault",
    "/wallet",
  ];

  // 4️⃣ Check if current path matches a protected route or subpath
  const isProtected = protectedRoutes.some((route) =>
    pathname === route || pathname.startsWith(route + "/")
  );

  // 5️⃣ Redirect unauthenticated users trying to access protected routes
  if (isProtected && !userId) {
    return NextResponse.redirect(new URL("/auth", request.url));
  }

  // 6️⃣ Default: allow
  return NextResponse.next();
}

// 7️⃣ Configure middleware matcher
export const config = {
  matcher: [
    "/",
    "/auth/:path*",
    "/onboarding/:path*",
    "/borrow/:path*",
    "/coming-soon/:path*",
    "/dev/:path*",
    "/earn/:path*",
    "/home/:path*",
    "/notifications/:path*",
    "/repayments/:path*",
    "/settings/:path*",
    "/vault/:path*",
    "/wallet/:path*",
  ],
};