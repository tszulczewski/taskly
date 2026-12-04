import type { Viewport } from "next";
import { Suspense } from "react";
import { TaskPage } from "../../components/tasks/task-page";

export const viewport: Viewport = { viewportFit: "cover" };

export default function Home() {
  return (
    <Suspense>
      <TaskPage />
    </Suspense>
  );
}
