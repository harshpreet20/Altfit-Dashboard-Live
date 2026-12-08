import { Shell } from '@/components/Shell';
import { Gate } from '@/components/Gate';

export default function DashLayout({ children }: { children: React.ReactNode }) {
  return (
    <Shell>
      <Gate>{children}</Gate>
    </Shell>
  );
}
