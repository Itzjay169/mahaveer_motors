import React from "react";
import { ensureSeeded } from "@/lib/seed";
import { getServerSession, isStaffRole } from "@/lib/auth";
import { AdminLoginGate } from "@/components/admin/AdminLoginGate";
import { AdminDashboardShell } from "@/components/admin/AdminDashboardShell";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  ensureSeeded();
  const session = await getServerSession();

  if (!session || !isStaffRole(session.role)) {
    return <AdminLoginGate />;
  }

  return (
    <AdminDashboardShell
      user={{
        id: session.id,
        name: session.name,
        email: session.email,
        role: session.role,
        permissions: session.permissions,
      }}
    />
  );
}
