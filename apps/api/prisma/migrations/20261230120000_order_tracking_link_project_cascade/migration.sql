ALTER TABLE "workspace_order_tracking_links"
    DROP CONSTRAINT "workspace_order_tracking_links_project_id_fkey";

ALTER TABLE "workspace_order_tracking_links"
    ADD CONSTRAINT "workspace_order_tracking_links_project_id_fkey"
    FOREIGN KEY ("project_id") REFERENCES "workspace_projects"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
