/*
  Warnings:

  - You are about to drop the column `mamopayChargeId` on the `orders` table. All the data in the column will be lost.
  - You are about to drop the column `mamopayLinkId` on the `orders` table. All the data in the column will be lost.
  - You are about to drop the column `mamopayLinkUrl` on the `orders` table. All the data in the column will be lost.
  - A unique constraint covering the columns `[razorpayOrderId]` on the table `orders` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[razorpayPaymentId]` on the table `orders` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterTable
ALTER TABLE "orders" DROP COLUMN "mamopayChargeId",
DROP COLUMN "mamopayLinkId",
DROP COLUMN "mamopayLinkUrl",
ADD COLUMN     "razorpayOrderId" TEXT,
ADD COLUMN     "razorpayPaymentId" TEXT,
ADD COLUMN     "razorpaySignature" TEXT,
ALTER COLUMN "currency" SET DEFAULT 'INR',
ALTER COLUMN "paymentGateway" SET DEFAULT 'razorpay';

-- AlterTable
ALTER TABLE "products" ALTER COLUMN "currency" SET DEFAULT 'INR';

-- CreateIndex
CREATE UNIQUE INDEX "orders_razorpayOrderId_key" ON "orders"("razorpayOrderId");

-- CreateIndex
CREATE UNIQUE INDEX "orders_razorpayPaymentId_key" ON "orders"("razorpayPaymentId");
