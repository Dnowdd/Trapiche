-- CreateIndex
CREATE INDEX "Activity_readingId_idx" ON "Activity"("readingId");

-- CreateIndex
CREATE INDEX "Activity_reviewId_idx" ON "Activity"("reviewId");

-- CreateIndex
CREATE INDEX "Activity_listId_idx" ON "Activity"("listId");

-- CreateIndex
CREATE INDEX "Notification_userId_readAt_idx" ON "Notification"("userId", "readAt");

-- CreateIndex
CREATE INDEX "Notification_reviewId_idx" ON "Notification"("reviewId");

-- CreateIndex
CREATE INDEX "Notification_commentId_idx" ON "Notification"("commentId");

-- CreateIndex
CREATE INDEX "Notification_listId_idx" ON "Notification"("listId");

-- CreateIndex
CREATE INDEX "Notification_ticketId_idx" ON "Notification"("ticketId");

-- CreateIndex
CREATE INDEX "Notification_loanId_idx" ON "Notification"("loanId");
