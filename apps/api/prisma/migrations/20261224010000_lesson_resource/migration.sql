ALTER TABLE "Lesson"
    ADD COLUMN "resourceName" TEXT,
    ADD COLUMN "resourceUrl" TEXT,
    ADD COLUMN "resourceSearchTerm" TEXT,
    ADD CONSTRAINT "Lesson_resource_check" CHECK (
        ("resourceName" IS NULL AND "resourceUrl" IS NULL AND "resourceSearchTerm" IS NULL)
        OR (
            "resourceName" IS NOT NULL AND btrim("resourceName") <> ''
            AND "resourceUrl" IS NOT NULL AND "resourceUrl" ~ '^https://[^[:space:]/?#]+'
        )
    );
