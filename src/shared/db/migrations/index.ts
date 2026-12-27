import type { MixedList } from "typeorm";
import { CreateIdentity1796586837904 } from "./1796586837904-CreateIdentity";
import { CreateOutbox1796586345152 } from "./1796586345152-CreateOutbox";
import { CreateAuditAndNotifications1796586849991 } from "./1796586849991-CreateAuditAndNotifications";
import { CreateCatalog1796591594479 } from "./1796591594479-CreateCatalog";
import { CreatePricing1796595907696 } from "./1796595907696-CreatePricing";
import { CreateShipping1796596113538 } from "./1796596113538-CreateShipping";
import { CreateCart1796596258195 } from "./1796596258195-CreateCart";
import { CreateOrderingAndPayment1796665488683 } from "./1796665488683-CreateOrderingAndPayment";
import { AddOrderInvoice1796731360343 } from "./1796731360343-AddOrderInvoice";
import { AddOrderCheckoutKey1796734238325 } from "./1796734238325-AddOrderCheckoutKey";
import { CreateProduction1796734538939 } from "./1796734538939-CreateProduction";
import { AddExpedition1796737790104 } from "./1796737790104-AddExpedition";
import { AddCancellation1796746688419 } from "./1796746688419-AddCancellation";
import { CreateCreator1796759515277 } from "./1796759515277-CreateCreator";
import { AddStickerFormat1796762404264 } from "./1796762404264-AddStickerFormat";
import { CreateCuration1796763638841 } from "./1796763638841-CreateCuration";
import { AddArtworkReview1796767662847 } from "./1796767662847-AddArtworkReview";
import { CreateLoginFailures1796795583338 } from "./1796795583338-CreateLoginFailures";
import { AddCategoryPage1796817693103 } from "./1796817693103-AddCategoryPage";
import { AddArtworkFraming1796828164038 } from "./1796828164038-AddArtworkFraming";
import { AddArtworkDerivatives1796829281065 } from "./1796829281065-AddArtworkDerivatives";
import { AddContourFormat1796830470241 } from "./1796830470241-AddContourFormat";
import { AddPrintBatches1796831509704 } from "./1796831509704-AddPrintBatches";
import { AllowHouseArtworks1796834376877 } from "./1796834376877-AllowHouseArtworks";
import { AddOrderBuyerContact1797357263340 } from "./1797357263340-AddOrderBuyerContact";
import { AddPaymentSettings1797359009910 } from "./1797359009910-AddPaymentSettings";
import { AddProductionSettings1797360233466 } from "./1797360233466-AddProductionSettings";
import { AddSavedAddresses1797639212541 } from "./1797639212541-AddSavedAddresses";
import { AddAccountChangeEvents1797641806216 } from "./1797641806216-AddAccountChangeEvents";
import { CreateSupport1797653845912 } from "./1797653845912-CreateSupport";
import { CreateFunnel1798383911893 } from "./1798383911893-CreateFunnel";
import { CreateRateLimitCounters1796792909035 } from "./1796792909035-CreateRateLimitCounters";
import { AddUserAnonymizedAt1796791279242 } from "./1796791279242-AddUserAnonymizedAt";
import { AddLedgerProduct1796789645555 } from "./1796789645555-AddLedgerProduct";
import { CreatePayout1796788752331 } from "./1796788752331-CreatePayout";
import { LinkProductToArtwork1796769161437 } from "./1796769161437-LinkProductToArtwork";

// Registre aqui cada migração gerada, em ordem cronológica.
// A lista explícita funciona igual no Next.js, no worker, na CLI e nos testes.
export const migrations: MixedList<string | (new () => unknown)> = [
  CreateOutbox1796586345152,
  CreateIdentity1796586837904,
  CreateAuditAndNotifications1796586849991,
  CreateCatalog1796591594479,
  CreatePricing1796595907696,
  CreateShipping1796596113538,
  CreateCart1796596258195,
  CreateOrderingAndPayment1796665488683,
  AddOrderInvoice1796731360343,
  AddOrderCheckoutKey1796734238325,
  CreateProduction1796734538939,
  AddExpedition1796737790104,
  AddCancellation1796746688419,
  CreateCreator1796759515277,
  AddStickerFormat1796762404264,
  CreateCuration1796763638841,
  AddArtworkReview1796767662847,
  LinkProductToArtwork1796769161437,
  CreatePayout1796788752331,
  AddLedgerProduct1796789645555,
  AddUserAnonymizedAt1796791279242,
  CreateRateLimitCounters1796792909035,
  CreateLoginFailures1796795583338,
  AddCategoryPage1796817693103,
  AddArtworkFraming1796828164038,
  AddArtworkDerivatives1796829281065,
  AddContourFormat1796830470241,
  AddPrintBatches1796831509704,
  AllowHouseArtworks1796834376877,
  AddOrderBuyerContact1797357263340,
  AddPaymentSettings1797359009910,
  AddProductionSettings1797360233466,
  AddSavedAddresses1797639212541,
  AddAccountChangeEvents1797641806216,
  CreateSupport1797653845912,
  CreateFunnel1798383911893,
];
