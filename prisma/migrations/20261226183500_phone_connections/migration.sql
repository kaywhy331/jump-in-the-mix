-- CreateTable
CREATE TABLE "PhoneConnection" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "canRead" BOOLEAN NOT NULL DEFAULT false,
    "tokenHash" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "lastUsedAt" TIMESTAMP(3),

    CONSTRAINT "PhoneConnection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PhoneReview" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "connectionId" TEXT,
    "ciphertext" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PhoneReview_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PhoneConnection_tokenHash_key" ON "PhoneConnection"("tokenHash");

-- CreateIndex
CREATE INDEX "PhoneConnection_userId_idx" ON "PhoneConnection"("userId");

-- CreateIndex
CREATE INDEX "PhoneConnection_expiresAt_idx" ON "PhoneConnection"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "PhoneConnection_workspaceId_userId_kind_key" ON "PhoneConnection"("workspaceId", "userId", "kind");

-- CreateIndex
CREATE INDEX "PhoneReview_workspaceId_userId_idx" ON "PhoneReview"("workspaceId", "userId");

-- CreateIndex
CREATE INDEX "PhoneReview_connectionId_idx" ON "PhoneReview"("connectionId");

-- CreateIndex
CREATE INDEX "PhoneReview_expiresAt_idx" ON "PhoneReview"("expiresAt");

-- AddForeignKey
ALTER TABLE "PhoneConnection" ADD CONSTRAINT "PhoneConnection_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PhoneConnection" ADD CONSTRAINT "PhoneConnection_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PhoneReview" ADD CONSTRAINT "PhoneReview_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PhoneReview" ADD CONSTRAINT "PhoneReview_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PhoneReview" ADD CONSTRAINT "PhoneReview_connectionId_fkey" FOREIGN KEY ("connectionId") REFERENCES "PhoneConnection"("id") ON DELETE CASCADE ON UPDATE CASCADE;
