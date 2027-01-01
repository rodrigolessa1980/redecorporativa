import { redirect } from "next/navigation";
import { getAccess, stepFor } from "@/lib/auth/session";

export default async function Home() {
  redirect(stepFor(await getAccess()));
}
