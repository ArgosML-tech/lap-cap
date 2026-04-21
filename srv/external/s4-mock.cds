// Mock S/4HANA OData entities — only the fields needed for lap-cap MVP
namespace S4Mock;

@cds.persistence.exists
entity BusinessPartner {
  key BusinessPartner         : String(10);
      BusinessPartnerCategory : String(1);
      BusinessPartnerFullName : String(200);
      Country                 : String(3);
      CreationDate            : String(10); // YYYY-MM-DD
      LastChangeDateTime      : DateTime;
}

@cds.persistence.exists
entity BusinessPartnerBank {
  key BusinessPartner   : String(10);
  key BankIdentification: String(10);
      BankCountryKey    : String(3);
      BankAccountName   : String(60);
      IBAN              : String(34);
      LastChangeDateTime: DateTime;
}

@cds.persistence.exists
entity SupplierInvoice {
  key SupplierInvoice    : String(10);
  key FiscalYear         : String(4);
      Supplier           : String(10);
      DocumentDate       : String(10);
      InvoiceGrossAmount : Decimal(15,2);
      DocumentCurrency   : String(5);
      LastChangeDateTime : DateTime;
}
