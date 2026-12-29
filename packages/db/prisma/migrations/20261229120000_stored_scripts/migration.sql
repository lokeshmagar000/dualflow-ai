-- CreateTable
CREATE TABLE "StoredScript" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "topic" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "lock" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'WAITING',
    "problem" TEXT,
    "pinnedAt" TIMESTAMP(3),
    "position" INTEGER NOT NULL DEFAULT 0,
    "storyId" TEXT,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StoredScript_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "StoredScript_storyId_key" ON "StoredScript"("storyId");

-- CreateIndex
CREATE INDEX "StoredScript_workspaceId_status_idx" ON "StoredScript"("workspaceId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "StoredScript_workspaceId_code_key" ON "StoredScript"("workspaceId", "code");

-- AddForeignKey
ALTER TABLE "StoredScript" ADD CONSTRAINT "StoredScript_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

