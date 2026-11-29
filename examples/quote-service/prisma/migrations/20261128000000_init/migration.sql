CREATE SCHEMA IF NOT EXISTS "public";

CREATE TYPE "RuleKind" AS ENUM ('VOLUME_DISCOUNT', 'DESTINATION_FEE');

CREATE TYPE "RateKind" AS ENUM ('SHIPPING', 'INSURANCE');

CREATE TABLE "rule" (
    "code" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "kind" "RuleKind" NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "minimum_quantity" INTEGER,
    "country_code" TEXT,
    "percentage" DECIMAL(5,2),
    "amount" DECIMAL(12,2),

    CONSTRAINT "rule_pkey" PRIMARY KEY ("code")
);

CREATE TABLE "catalog_item" (
    "sku" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "unit_price" DECIMAL(12,2) NOT NULL,
    "weight_grams" INTEGER NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "catalog_item_pkey" PRIMARY KEY ("sku")
);

CREATE TABLE "pricing_config" (
    "id" TEXT NOT NULL,
    "currency" TEXT NOT NULL,
    "tax_rate" DECIMAL(6,4) NOT NULL,
    "handling_fee" DECIMAL(12,2) NOT NULL,

    CONSTRAINT "pricing_config_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "quote" (
    "id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "customer_name" TEXT NOT NULL,
    "customer_email" TEXT NOT NULL,
    "customer_phone" TEXT NOT NULL,
    "card_last_four" TEXT NOT NULL,
    "destination_country" TEXT NOT NULL,
    "destination_postal_code" TEXT NOT NULL,
    "currency" TEXT NOT NULL,
    "subtotal" DECIMAL(14,2) NOT NULL,
    "discount_total" DECIMAL(14,2) NOT NULL,
    "fee_total" DECIMAL(14,2) NOT NULL,
    "shipping_total" DECIMAL(14,2) NOT NULL,
    "insurance_total" DECIMAL(14,2) NOT NULL,
    "tax_total" DECIMAL(14,2) NOT NULL,
    "total" DECIMAL(14,2) NOT NULL,

    CONSTRAINT "quote_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "quote_item" (
    "id" UUID NOT NULL,
    "quote_id" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "sku" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unit_price" DECIMAL(12,2) NOT NULL,
    "discount" DECIMAL(14,2) NOT NULL,
    "line_total" DECIMAL(14,2) NOT NULL,

    CONSTRAINT "quote_item_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "quote_fee" (
    "id" UUID NOT NULL,
    "quote_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,

    CONSTRAINT "quote_fee_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "quote_rate" (
    "id" UUID NOT NULL,
    "quote_id" UUID NOT NULL,
    "kind" "RateKind" NOT NULL,
    "service_level" TEXT NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "estimated_days" INTEGER,
    "selected" BOOLEAN NOT NULL,

    CONSTRAINT "quote_rate_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "quote_item_quote_id_position_key" ON "quote_item"("quote_id", "position");

CREATE UNIQUE INDEX "quote_fee_quote_id_code_key" ON "quote_fee"("quote_id", "code");

CREATE UNIQUE INDEX "quote_rate_quote_id_kind_service_level_key" ON "quote_rate"("quote_id", "kind", "service_level");

ALTER TABLE "quote_item" ADD CONSTRAINT "quote_item_quote_id_fkey" FOREIGN KEY ("quote_id") REFERENCES "quote"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "quote_item" ADD CONSTRAINT "quote_item_sku_fkey" FOREIGN KEY ("sku") REFERENCES "catalog_item"("sku") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "quote_fee" ADD CONSTRAINT "quote_fee_quote_id_fkey" FOREIGN KEY ("quote_id") REFERENCES "quote"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "quote_rate" ADD CONSTRAINT "quote_rate_quote_id_fkey" FOREIGN KEY ("quote_id") REFERENCES "quote"("id") ON DELETE CASCADE ON UPDATE CASCADE;
