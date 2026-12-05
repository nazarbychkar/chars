import PageBreadcrumb from "@/components/admin/PageBreadCrumb";
import VisitsAnalytics from "@/components/admin/analytics/VisitsAnalytics";
import { Metadata } from "next";

export const metadata: Metadata = {
  title: "Відвідування | CHARS Admin",
  description: "Аналітика переглядів сторінок CHARS",
};

export default function VisitsAnalyticsPage() {
  return (
    <div>
      <PageBreadcrumb pageTitle="Відвідування" />
      <VisitsAnalytics />
    </div>
  );
}
