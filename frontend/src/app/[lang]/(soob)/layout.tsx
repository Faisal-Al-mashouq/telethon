import { StaffShell } from "@/components/app/StaffShell";

export default function SoobLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <StaffShell>{children}</StaffShell>;
}
