ALTER TABLE "workspace_projects"
  DROP CONSTRAINT "workspace_projects_fkey_client_id",
  ADD CONSTRAINT "workspace_projects_fkey_client_id"
    FOREIGN KEY ("client_id") REFERENCES "workspace_clients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "workspace_payments"
  DROP CONSTRAINT "workspace_payments_fkey_project_id",
  ADD CONSTRAINT "workspace_payments_fkey_project_id"
    FOREIGN KEY ("project_id") REFERENCES "workspace_projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "workspace_expenses"
  DROP CONSTRAINT "workspace_expenses_fkey_project_id",
  ADD CONSTRAINT "workspace_expenses_fkey_project_id"
    FOREIGN KEY ("project_id") REFERENCES "workspace_projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
