"use client";

import { useRouter } from "next/navigation";

export default function LogoutButton() {
  const router = useRouter();

  async function logout() {
    await fetch("/api/team/login", { method: "DELETE" });
    router.replace("/team/login");
    router.refresh();
  }

  return (
    <button type="button" className="btn-secondary" onClick={logout}>
      Log out
    </button>
  );
}
