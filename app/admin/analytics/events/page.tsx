import PageBreadcrumb from "@/components/admin/PageBreadCrumb";
import EventsJournal from "@/components/admin/analytics/EventsJournal";
import { Metadata } from "next";

export const metadata: Metadata = {
  title: "Журнал подій | CHARS Admin",
  description: "Журнал аналітичних подій CHARS",
};

export default function EventsAnalyticsPage() {
  return (
    <div>
      <PageBreadcrumb pageTitle="Журнал подій" />
      <EventsJournal />
    </div>
  );
}
