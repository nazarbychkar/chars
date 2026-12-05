import PageBreadcrumb from "@/components/admin/PageBreadCrumb";
import PaymentsAnalytics from "@/components/admin/analytics/PaymentsAnalytics";
import { Metadata } from "next";

export const metadata: Metadata = {
  title: "Оплати | CHARS Admin",
  description: "Аналітика оплат і клієнтів CHARS",
};

export default function PaymentsAnalyticsPage() {
  return (
    <div>
      <PageBreadcrumb pageTitle="Оплати" />
      <PaymentsAnalytics />
    </div>
  );
}
