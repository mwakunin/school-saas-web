import { type ReactNode, Suspense } from "react";

import { Gate, Role } from "@/components/gate";
import { Header } from "@/components/header";

export default function SchoolLayout({ children }: { children: ReactNode }) {
  return (
    <Gate>
      <Header />
      <main id="page" className="mx-auto max-w-6xl space-y-6 px-5 pb-16 pt-8">
        <Role>
          {/* The pages read their choices from the address, which is not known until they are in a browser. */}
          <Suspense>{children}</Suspense>
        </Role>
      </main>
    </Gate>
  );
}
