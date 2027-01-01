import type { CookieOptionsWithName } from "@supabase/ssr";

// Toda autenticação acontece no servidor, então o token nunca precisa ser lido por JavaScript.
export const cookieOptions: CookieOptionsWithName = {
  name: "flow-session",
  httpOnly: true,
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production" && !process.env.NEXT_PUBLIC_SUPABASE_URL?.startsWith("http://127.0.0.1"),
  path: "/",
};
