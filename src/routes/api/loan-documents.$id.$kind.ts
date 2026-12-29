import { createFileRoute } from "@tanstack/react-router";

// Downloads a PDF attached to a loan. Approved users only.
export const Route = createFileRoute("/api/loan-documents/$id/$kind")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const { getSessionUser } = await import("@/server/auth.server");
        const user = await getSessionUser();
        if (!user) return new Response("Unauthorized", { status: 401 });
        if (!user.role) return new Response("Forbidden", { status: 403 });
        if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(params.id))
          return new Response("Not found", { status: 404 });

        const { request, sql } = await import("@/server/db.server");
        const req = await request();
        const { recordset } = await req
          .input("id", sql.UniqueIdentifier, params.id)
          .input("kind", sql.NVarChar(20), params.kind)
          .query<{ code: string; kind: string; data: Buffer }>(
            `SELECT l.code, d.kind, d.data
               FROM dbo.loan_documents d JOIN dbo.loans l ON l.id = d.loan_id
              WHERE d.loan_id = @id AND d.kind = @kind`,
          );
        const doc = recordset[0];
        if (!doc) return new Response("Not found", { status: 404 });
        return new Response(new Uint8Array(doc.data), {
          headers: {
            "content-type": "application/pdf",
            "content-length": String(doc.data.length),
            "content-disposition": `attachment; filename="${doc.code}-${doc.kind}.pdf"`,
            "x-content-type-options": "nosniff",
            "cache-control": "private, no-store",
          },
        });
      },
    },
  },
});
