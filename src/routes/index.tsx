import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "DepositDesk — Track every deposit" },
      {
        name: "description",
        content: "Track who holds each deposit, when it's due back, and send return reminders.",
      },
      { property: "og:title", content: "DepositDesk — Track every deposit" },
      {
        property: "og:description",
        content: "Track who holds each deposit, when it's due back, and send return reminders.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  // The signed-in area sends anyone without a session to /auth.
  beforeLoad: () => {
    throw redirect({ to: "/deposits" });
  },
});
