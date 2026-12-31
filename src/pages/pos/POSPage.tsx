//src/pages/pos/POSPage.tsx
import { useEffect, useRef, useState } from "react";
import { getProductByBarcode, checkoutSale, updateSaleRemark } from "../../api/posApi";
import { getProducts } from "../../api/productApi";
import { useCartStore } from "../../store/cartStore";
import { useToast } from "../../store/toastStore";
import { useBeep } from "../../hooks/useBeep";
// import { printReceipt } from "../../utils/printReceipt";
import { getCustomers, createCustomer, getCustomerById, type Customer } from "../../api/customerApi";
import CustomerFormModal from "../../components/CustomerFormModal";
import CustomerSelect from "../../components/CustomerSelect";
import CustomerOutstandingDisplay from "../../components/CustomerOutstandingDisplay";

interface Product {
  id: string;
  name: string;
  barcode: string;
  price: number;
  costPrice: number;
  discount?: number;
  stockQty: number;
  warrantyMonths?: number;
  brand?: { id: string; name: string } | null;
}

export default function POSPage() {
  const [barcode, setBarcode] = useState("");
  const [search, setSearch] = useState("");
  const [cash, setCash] = useState(0);

  const [paymentMode, setPaymentMode] = useState<"cash" | "credit" | "card">("credit");

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState("");

  const [customerNameInput, setCustomerNameInput] = useState("");
  const [customerPhoneInput, setCustomerPhoneInput] = useState("");

  const [paidAmount, setPaidAmount] = useState(0);

  const [results, setResults] = useState<Product[]>([]);
  const [showResults, setShowResults] = useState(false);
  const [selectedResultIndex, setSelectedResultIndex] = useState(-1); // For keyboard navigation

  const [showCustomerModal, setShowCustomerModal] = useState(false);
  const [isCreatingCustomer, setIsCreatingCustomer] = useState(false);
  // True while the sale request runs. It stops a second tap from sending
  // the same sale again.
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [invoiceDiscountPercent, setInvoiceDiscountPercent] = useState(0);

  // Print Selection Modal States
  const [printSizeModal, setPrintSizeModal] = useState<"A4" | "Thermal" | null>(null);
  const [pendingReceiptData, setPendingReceiptData] = useState<any>(null);
  const [receiptRemark, setReceiptRemark] = useState("");
  // Optional remark typed on the billing page. It is saved with the sale.
  const [saleRemark, setSaleRemark] = useState("");

  const barcodeRef = useRef<HTMLInputElement | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);
  const resultsRef = useRef<HTMLDivElement | null>(null);

  const {
    items,
    addItem,
    removeItem,
    increaseQty,
    decreaseQty,
    clearCart,
    updateItem,
  } = useCartStore();

  const { showToast } = useToast();
  const { beep } = useBeep();

  useEffect(() => {
    loadCustomers();
  }, []);

  // ✅ FIXED: Accurate math using discountPercent and discountRs
  const subTotalAfterItemDiscount = items.reduce((acc, i) => {
    const pctDisc = (i.discountPercent || 0) / 100;
    const priceAfterPercent = i.price - (i.price * pctDisc);
    const priceAfterDiscounts = Math.max(0, priceAfterPercent - (i.discountRs || 0));
    const baseTotal = priceAfterDiscounts * i.quantity;
    const addTotal = (i.additionalPrice || 0) * i.quantity;
    const deductTotal = (i.deductPrice || 0) * i.quantity;

    return acc + baseTotal + addTotal - deductTotal;
  }, 0);

  const invoiceDiscountAmount = (subTotalAfterItemDiscount * (invoiceDiscountPercent / 100));
  const total = subTotalAfterItemDiscount - invoiceDiscountAmount;

  const change = cash - total;
  const balance = total - paidAmount;

  const loadCustomers = async () => {
    try {
      const data = await getCustomers();
      setCustomers(data || []);
    } catch {
      showToast("Failed to load customers", "error");
    }
  };

  // ✅ Refresh customer data when selected customer changes or after checkout
  const refreshCustomerData = async () => {
    await loadCustomers();
    if (selectedCustomerId) {
      const updatedCustomer = customers.find(c => c.id === selectedCustomerId);
      console.log("Updated customer data:", updatedCustomer);
    }
  };
  console.log(refreshCustomerData);

  useEffect(() => {
    setSelectedCustomerId("");
    setCustomerNameInput("");
    setCustomerPhoneInput("");
  }, [paymentMode]);

  useEffect(() => {
    barcodeRef.current?.focus();
  }, []);

  // ✅ Keyboard navigation for search results
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!showResults || results.length === 0) return;

      if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedResultIndex((prev) =>
          prev < results.length - 1 ? prev + 1 : prev
        );
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedResultIndex((prev) => (prev > 0 ? prev - 1 : -1));
      } else if (e.key === "Enter" && selectedResultIndex >= 0) {
        e.preventDefault();
        const selected = results[selectedResultIndex];
        if (selected) {
          addItem({
            id: selected.id,
            name: selected.name,
            barcode: selected.barcode,
            price: selected.price,
            costPrice: selected.costPrice || 0,
            quantity: 1,
            discountRs: selected.discount || 0,
            stockQty: selected.stockQty || 0,
          });
          beep();
          setSearch("");
          setShowResults(false);
          setSelectedResultIndex(-1);
          barcodeRef.current?.focus();
        }
      } else if (e.key === "Escape") {
        setShowResults(false);
        setSelectedResultIndex(-1);
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [showResults, results, selectedResultIndex, addItem, beep]);

  useEffect(() => {
    const delay = setTimeout(async () => {
      if (!search.trim()) {
        setResults([]);
        setShowResults(false);
        setSelectedResultIndex(-1);
        return;
      }
      const data = await getProducts();
      const filtered = data.filter(
        (p: Product) =>
          p.name.toLowerCase().includes(search.toLowerCase()) ||
          p.barcode.includes(search)
      );
      setResults(filtered);
      setShowResults(true);
      setSelectedResultIndex(-1);
    }, 300);
    return () => clearTimeout(delay);
  }, [search]);

  // ✅ Scroll selected item into view
  useEffect(() => {
    if (selectedResultIndex >= 0 && resultsRef.current) {
      const selectedElement = resultsRef.current.children[selectedResultIndex] as HTMLElement;
      if (selectedElement) {
        selectedElement.scrollIntoView({ block: 'nearest' });
      }
    }
  }, [selectedResultIndex]);

  const handleScan = async () => {
    if (!barcode) return;
    try {
      const product = await getProductByBarcode(barcode);
      addItem({
        id: product.id,
        name: product.name,
        barcode: product.barcode,
        price: product.price,
        costPrice: product.costPrice || 0,
        quantity: 1,
        discountRs: product.discount || 0,
        stockQty: product.stockQty || 0,
      });
      beep();
      setBarcode("");
      barcodeRef.current?.focus();
    } catch (error) {
      showToast("Product not found", "error");
    }
  };

  const handleCustomerSelect = (customerId: string) => {
    setSelectedCustomerId(customerId);
    if (customerId) {
      const found = customers.find((c) => c.id === customerId);
      if (found) {
        setCustomerNameInput(found.name);
        setCustomerPhoneInput(found.phone);
      }
    } else {
      setCustomerNameInput("");
      setCustomerPhoneInput("");
    }
  };

  const handleCreateCustomer = async (formData: any) => {
    setIsCreatingCustomer(true);
    try {
      const data = await createCustomer({
        Name: formData.name,
        Phone: formData.phone,
        Email: formData.email || undefined,
        Address: formData.address || undefined,
        City: formData.city || undefined,
        State: formData.state || undefined,
        PostalCode: formData.postalCode || undefined,
        Country: formData.country || "Bangladesh",
        Route: formData.route || "Jaffna",
        CompanyName: formData.companyName || undefined,
        TaxNumber: formData.taxNumber || undefined,
        CustomerType: formData.customerType || "RETAIL",
        CreditLimit: formData.creditLimit || 1000000,
        PaymentTerms: formData.paymentTerms || "Due on receipt",
        Notes: formData.notes || undefined,
      });

      await loadCustomers();
      setSelectedCustomerId(data.id);
      setShowCustomerModal(false);
      showToast("Customer added successfully", "success");
    } catch (error: any) {
      showToast(
        error?.response?.data?.message || "Failed to add customer",
        "error"
      );
    } finally {
      setIsCreatingCustomer(false);
    }
  };

  const handleCheckout = async () => {
    if (isSubmitting) return;

    if (items.length === 0) {
      showToast("Cart is empty", "error");
      return;
    }

    if (paymentMode === "cash" && cash < total) {
      showToast("Insufficient cash", "error");
      return;
    }

    if (paymentMode === "credit" && !selectedCustomerId) {
      showToast("Select customer", "error");
      return;
    }

    setIsSubmitting(true);
    try {
      let payload: any = {
        items: items.map((i) => ({
          productId: i.id,
          quantity: i.quantity,
          discount: (i.discountRs || 0) + ((i.discountPercent || 0) / 100 * i.price),
        })),
        paidAmount: paymentMode === "cash" || paymentMode === "card" ? cash : paidAmount,
        invoiceDiscount: invoiceDiscountAmount,
        paymentMode: paymentMode,
        remark: saleRemark.trim() || undefined,
      };

      let receiptCustomerName = "";
      let receiptCustomerPhone = "";
      let customerCreditBalance = 0;

      if (paymentMode === "credit") {
        payload.customerId = selectedCustomerId;
        payload.customerName = null;
        payload.customerPhone = null;

        const selectedCustomer = await getCustomerById(selectedCustomerId);
        receiptCustomerName = selectedCustomer?.name || "";
        receiptCustomerPhone = selectedCustomer?.phone || "";
        customerCreditBalance = selectedCustomer?.creditBalance || 0;
      } else {
        payload.customerId = null;
        payload.customerName = customerNameInput || null;
        payload.customerPhone = customerPhoneInput || null;
        receiptCustomerName = customerNameInput;
        receiptCustomerPhone = customerPhoneInput;
      }

      const res = await checkoutSale(payload);
      console.log("Checkout response:", res);

      showToast("Checkout successful", "success");

      const totalOutstanding = paymentMode === "credit"
        ? customerCreditBalance + balance
        : 0;

      setPendingReceiptData({
        saleId: res?.Id,
        invoiceNumber: res?.InvoiceNumber,
        items: items.map((i) => ({
          name: i.name,
          quantity: i.quantity,
          price: i.price,
          discountPercent: i.discountPercent || 0,
          discountRs: i.discountRs || 0,
        })),
        total,
        paid: paymentMode === "cash" || paymentMode === "card" ? cash : paidAmount,
        change: paymentMode === "cash" ? change : 0,
        balance: paymentMode === "credit" ? balance : 0,
        paymentMode,
        customerName: receiptCustomerName,
        customerPhone: receiptCustomerPhone,
        customerAddress: selectedCustomer?.address || "",
        invoiceDiscount: invoiceDiscountPercent,
        invoiceDiscountAmount: invoiceDiscountAmount,
        previousOutstanding: customerCreditBalance,
        outstandingBalance: totalOutstanding,
        totalDue: totalOutstanding,
        remark: saleRemark.trim(),
      });

      setReceiptRemark(saleRemark.trim());
      setSaleRemark("");
      setPrintSizeModal("Thermal");

      clearCart();
      setCash(0);
      setPaidAmount(0);
      setPaymentMode("cash");
      setInvoiceDiscountPercent(0);
      setCustomerNameInput("");
      setCustomerPhoneInput("");

      await loadCustomers();
      setSelectedCustomerId("");

    } catch (error: any) {
      showToast(
        error?.response?.data?.message || "Checkout failed",
        "error"
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePrintComplete = () => {
    setPrintSizeModal(null);
    setPendingReceiptData(null);
    setReceiptRemark("");
    setSaleRemark("");
  };

  const handlePrintChoice = async (size: "Thermal" | "A4") => {
    const data = pendingReceiptData;
    if (!data) return;

    const remark = receiptRemark.trim();
    const saleId = data.saleId;
    const remarkChanged = remark !== (data.remark || "");
    const printData = { ...data, remark: remark || undefined };

    // Print first. Do not wait for the network before window.open,
    // or the browser blocks the print window.
    if (size === "Thermal") {
      const { printReceipt } = await import("../../utils/printReceipt");
      printReceipt(printData);
    } else {
      const { printA4Receipt } = await import("../../utils/printA4Receipt");
      printA4Receipt(printData);
    }

    // Save the remark on the sale so the admin reprint shows it again.
    if (remarkChanged && saleId) {
      updateSaleRemark(saleId, remark).catch((err: any) => {
        showToast(err?.response?.data?.message || "Remark not saved", "error");
      });
    }

    handlePrintComplete();
  };

  const selectedCustomer = customers.find(c => c.id === selectedCustomerId);

  return (
    <div className="min-h-screen bg-[#F1F5FF] p-4 md:p-6 font-sans text-[#0F1B33]">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 max-w-[1400px] mx-auto">

        {/* LEFT COLUMN */}
        <div className="lg:col-span-7 flex flex-col gap-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* SCAN */}
            <div className="bg-white border border-[#DEE7FF] rounded-xl shadow-[0_2px_12px_rgba(15,27,51,0.06)] p-4">
              <label className="text-xs font-bold tracking-wider text-[#64719A] uppercase mb-2 block">Scan Barcode</label>
              <div className="flex items-center bg-white border border-[#DEE7FF] rounded-xl focus-within:border-[#2F5BE8] focus-within:ring-1 focus-within:ring-[#2F5BE8] transition-colors">
                <div className="pl-3 pr-2 text-[#8A97B8]">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square">
                    <path d="M3 5v14M7 5v14M10 5v14M14 5v10M17 5v14M21 5v14" />
                  </svg>
                </div>
                <input
                  ref={barcodeRef}
                  value={barcode}
                  onChange={(e) => setBarcode(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleScan()}
                  placeholder="Ready to scan..."
                  className="w-full py-2.5 pr-3 text-sm font-mono outline-none placeholder:text-[#8A97B8]"
                />
              </div>
            </div>

            {/* SEARCH - Updated with keyboard navigation */}
            <div className="bg-white border border-[#DEE7FF] rounded-xl shadow-[0_2px_12px_rgba(15,27,51,0.06)] p-4 relative">
              <label className="text-xs font-bold tracking-wider text-[#64719A] uppercase mb-2 block">Find Product</label>
              <div className="flex items-center bg-white border border-[#DEE7FF] rounded-xl focus-within:border-gray-500 focus-within:ring-1 focus-within:ring-gray-500 transition-colors">
                <div className="pl-3 pr-2 text-[#8A97B8]">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <circle cx="11" cy="11" r="7" />
                    <path d="M21 21l-4.35-4.35" strokeLinecap="square" />
                  </svg>
                </div>
                <input
                  ref={searchRef}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "Enter") {
                      e.preventDefault();
                    }
                  }}
                  className="w-full py-2.5 pr-3 text-sm outline-none placeholder:text-[#8A97B8]"
                  placeholder="Search name or barcode... (↓↑ to navigate)"
                />
                {search && (
                  <button
                    onClick={() => {
                      setSearch("");
                      setShowResults(false);
                      setSelectedResultIndex(-1);
                      searchRef.current?.focus();
                    }}
                    className="  pr-3 text-[#8A97B8] hover:text-[#47547A]"
                  >
                    ✕
                  </button>
                )}
              </div>

              {/* SEARCH RESULTS DROPDOWN */}
              {showResults && results.length > 0 && (
                <div
                  ref={resultsRef}
                  className="absolute left-0 right-0 top-full mt-1 bg-white border border-[#DEE7FF] shadow-xl max-h-72 overflow-y-auto rounded-xl z-20"
                >
                  {results.map((p, index) => (
                    <div
                      key={p.id}
                      onClick={() => {
                        addItem({
                          id: p.id,
                          name: p.name,
                          barcode: p.barcode,
                          price: p.price,
                          costPrice: p.costPrice || 0,
                          quantity: 1,
                          discountRs: p.discount || 0,
                          stockQty: p.stockQty || 0,
                        });
                        beep();
                        setSearch("");
                        setShowResults(false);
                        setSelectedResultIndex(-1);
                        searchRef.current?.blur();
                        barcodeRef.current?.focus();
                      }}
                      className={`flex items-center justify-between px-4 py-3 hover:bg-[#F7F9FF] cursor-pointer border-b border-[#EEF3FF] last:border-0 transition-colors ${index === selectedResultIndex ? 'bg-blue-50 border-l-4 border-l-[#2F5BE8]' : ''
                        }`}
                    >
                      <div className="flex-1 pr-4">
                        <p className="font-semibold text-[#1D2B4F] text-sm">{p.name}</p>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-[11px]">
                          <span className="flex items-center gap-1 text-[#8A97B8]"><span className="font-mono">#{p.barcode}</span></span>
                          <span className="w-px h-3 bg-[#DEE7FF]"></span>
                          <span className="text-[#64719A]">Stock: <span className="font-medium text-[#33405F]">{p.stockQty}</span></span>
                          {(p.warrantyMonths ?? 0) > 0 && (<><span className="w-px h-3 bg-[#DEE7FF]"></span><span className="text-[#64719A]">Warranty: <span className="font-medium text-[#33405F]">{p.warrantyMonths}m</span></span></>)}
                          {p.brand && (<><span className="w-px h-3 bg-[#DEE7FF]"></span><span className="flex items-center gap-1 text-[#64719A]">Brand: <span className="font-medium text-[#33405F]">{p.brand.name}</span></span></>)}
                        </div>
                      </div>

                      <div className="flex flex-col items-end shrink-0">
                        <span className="font-mono font-bold text-[#2F5BE8] text-sm">Rs {p.price.toFixed(2)}</span>
                        {(p.discount ?? 0) > 0 && (
                          <span className="text-[10px] font-medium text-[#64719A] mt-0.5">
                            Ref Disc: -Rs {p.discount?.toFixed(2)}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                  <div className="px-4 py-2 bg-[#F7F9FF] text-xs text-[#8A97B8] border-t border-[#E5ECFF] flex justify-between">
                    <span>↑↓ to navigate</span>
                    <span>Enter to select</span>
                    <span>Esc to close</span>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* CART - Updated with editable quantity and stock display */}
          <div className="bg-white border border-[#DEE7FF] rounded-xl shadow-[0_2px_12px_rgba(15,27,51,0.06)] flex-1 flex flex-col min-h-[400px]">
            <div className="px-4 py-3 border-b border-[#DEE7FF] flex items-center justify-between bg-[#F7F9FF]">
              <h2 className="text-xs font-bold tracking-wider text-[#47547A] uppercase">Current Sale</h2>
              <span className="text-xs font-bold bg-[#E4EBFF] text-[#47547A] px-2 py-1 rounded-xl">
                {items.length} {items.length === 1 ? "ITEM" : "ITEMS"}
              </span>
            </div>

            <div className="flex-1 overflow-y-auto p-4">
              {items.length === 0 ? (
                <div className="h-full flex items-center justify-center text-[#8A97B8] text-sm font-medium uppercase tracking-widest">
                  Cart is empty
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm min-w-[700px]">
                    <thead className="text-xs text-[#64719A] uppercase border-b border-[#E5ECFF]">
                      <tr>
                        <th className="pb-2 font-bold text-left min-w-[140px]">Item</th>
                        <th className="pb-2 font-bold text-center w-24">Qty</th>
                        <th className="pb-2 font-bold text-center w-20">Disc %</th>
                        <th className="pb-2 font-bold text-center w-20">Disc Rs</th>
                        <th className="pb-2 font-bold text-center w-20">Add Rs</th>
                        <th className="pb-2 font-bold text-center w-20">Ded Rs</th>
                        <th className="pb-2 font-bold text-right w-24">Total</th>
                        <th className="pb-2 font-bold text-center w-10"></th>
                      </tr>
                    </thead>
                    <tbody>
                      {items.map((i) => {
                        const costPrice = i.costPrice || 0;
                        const unitPrice = i.price;
                        const pctDisc = i.discountPercent || 0;
                        const rsDisc = i.discountRs || 0;

                        const priceAfterPct = unitPrice - (unitPrice * (pctDisc / 100));
                        let priceAfterRs = priceAfterPct - rsDisc;
                        if (priceAfterRs < 0) priceAfterRs = 0;

                        const baseTotal = priceAfterRs * i.quantity;
                        const addTotal = (i.additionalPrice || 0) * i.quantity;
                        const deductTotal = (i.deductPrice || 0) * i.quantity;
                        const minimumLineTotal = i.costPrice * i.quantity;
                        const lineTotal = Math.max(minimumLineTotal, baseTotal + addTotal - deductTotal);

                        return (
                          <tr key={i.id} className="border-b border-[#EEF3FF] last:border-0 group hover:bg-[#F7F9FF]">
                            <td className="py-3 pr-2">
                              <div className="flex flex-col">
                                <p className="font-semibold text-[#1D2B4F]">
                                  {i.name}
                                  <span className="ml-2 text-xs font-normal text-[#8A97B8]">
                                    (Stock: {i.stockQty || 0})
                                  </span>
                                </p>
                                <div className="flex flex-wrap gap-x-2 text-xs text-[#64719A] mt-0.5">
                                  <span>Sell: Rs {i.price.toFixed(2)}</span>
                                  <span className="text-[#8A97B8]">|</span>
                                  <span className="text-[#8A97B8]">Cost: Rs {costPrice.toFixed(2)}</span>
                                </div>
                              </div>
                            </td>

                            <td className="py-3 px-2 align-middle">
                              <div className="flex items-center justify-center gap-1 border border-[#DEE7FF] rounded-xl bg-white overflow-hidden w-fit mx-auto">
                                <button
                                  onClick={() => decreaseQty(i.id)}
                                  className="w-8 h-8 flex items-center justify-center text-[#47547A] hover:bg-[#F1F5FF] hover:text-[#0F1B33] transition-colors"
                                  disabled={i.quantity <= 1}
                                >
                                  −
                                </button>
                                <input
                                  type="number" step="0.01"
                                  min="1"
                                  max={i.stockQty || 999}
                                  value={i.quantity}
                                  onChange={(e) => {
                                    const val = parseInt(e.target.value);
                                    if (!isNaN(val) && val >= 1) {
                                      const maxQty = i.stockQty || 999;
                                      const newQty = Math.min(val, maxQty);
                                      if (updateItem) {
                                        updateItem(i.id, { quantity: newQty });
                                      }
                                      if (val > maxQty) {
                                        showToast(`Max stock available: ${maxQty}`, "warning");
                                      }
                                    }
                                  }}
                                  className="w-12 text-center font-mono font-bold text-sm border-0 outline-none bg-transparent [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                                />
                                <button
                                  onClick={() => increaseQty(i.id)}
                                  className="w-8 h-8 flex items-center justify-center text-[#47547A] hover:bg-[#F1F5FF] hover:text-[#0F1B33] transition-colors"
                                  disabled={i.quantity >= (i.stockQty || 999)}
                                >
                                  +
                                </button>
                              </div>
                              {i.stockQty !== undefined && i.stockQty > 0 && i.quantity >= i.stockQty && (
                                <span className="text-[9px] text-red-500 block text-center mt-0.5">Max stock</span>
                              )}
                            </td>

                            <td className="py-3 px-1 align-middle">
                              <input
                                type="number" step="0.01"
                                min="0"
                                max="100"
                                value={i.discountPercent || 0}
                                onChange={(e) => {
                                  const val = Number(e.target.value);
                                  const newPrice = i.price - (i.price * (val / 100));
                                  if (val > 0 && newPrice < costPrice) {
                                    showToast("Cannot discount below cost price!", "error");
                                    return;
                                  }
                                  if (updateItem) {
                                    updateItem(i.id, { discountPercent: val >= 0 ? val : 0 });
                                  }
                                }}
                                className="w-full text-center text-xs border border-[#E5ECFF] rounded-xl py-1 outline-none focus:border-[#2F5BE8] font-mono"
                                placeholder="0"
                              />
                            </td>

                            <td className="py-3 px-1 align-middle">
                              <input
                                type="number" step="0.01"
                                min="0"
                                value={i.discountRs || 0}
                                onChange={(e) => {
                                  const val = Number(e.target.value);
                                  if (val < 0) return;
                                  const priceAfterPct = i.price - (i.price * ((i.discountPercent || 0) / 100));
                                  if (val > 0 && (priceAfterPct - val) < i.costPrice) {
                                    showToast("Rs discount cannot drop unit price below cost price!", "error");
                                    return;
                                  }
                                  if (updateItem) {
                                    updateItem(i.id, { discountRs: val >= 0 ? val : 0 });
                                  }
                                }}
                                className="w-full text-center text-xs border border-[#E5ECFF] rounded-xl py-1 outline-none focus:border-[#2F5BE8] font-mono"
                                placeholder="0"
                              />
                            </td>

                            <td className="py-3 px-1 align-middle">
                              <input
                                type="number" step="0.01"
                                min="0"
                                value={i.additionalPrice || 0}
                                onChange={(e) => {
                                  const val = Number(e.target.value);
                                  if (updateItem) {
                                    updateItem(i.id, { additionalPrice: val >= 0 ? val : 0 });
                                  }
                                }}
                                className="w-full text-center text-xs border border-[#E5ECFF] rounded-xl py-1 outline-none focus:border-[#2F5BE8] font-mono"
                                placeholder="0"
                              />
                            </td>

                            <td className="py-3 px-1 align-middle">
                              <input
                                type="number" step="0.01"
                                min="0"
                                value={i.deductPrice || 0}
                                onChange={(e) => {
                                  const val = Number(e.target.value);
                                  if (val < 0) return;
                                  const priceAfterPct = i.price - (i.price * ((i.discountPercent || 0) / 100));
                                  const priceAfterPctRs = Math.max(0, priceAfterPct - (i.discountRs || 0));
                                  if (val > 0 && (priceAfterPctRs - val) < i.costPrice) {
                                    showToast("Deduction cannot drop unit price below cost price!", "error");
                                    return;
                                  }
                                  if (updateItem) {
                                    updateItem(i.id, { deductPrice: val >= 0 ? val : 0 });
                                  }
                                }}
                                className="w-full text-center text-xs border border-[#E5ECFF] rounded-xl py-1 outline-none focus:border-[#2F5BE8] font-mono"
                                placeholder="0"
                              />
                            </td>

                            <td className="py-3 pl-2 text-right align-middle">
                              <span className="font-mono font-bold text-[#0F1B33]">
                                Rs {Math.max(0, lineTotal).toFixed(2)}
                              </span>
                            </td>
                            <td className="py-3 text-center align-middle">
                              <button onClick={() => removeItem(i.id)} className="text-[#8A97B8] hover:text-red-600 transition-colors p-1" title="Remove item">
                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square">
                                  <path d="M3 6h18M8 6V4h8v2m-2 14H10a2 2 0 01-2-2V8h8v10a2 2 0 01-2 2z" />
                                </svg>
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN - Same as before */}
        <div className="lg:col-span-5 flex flex-col gap-4">
          <div className="bg-gradient-to-br from-[#2F5BE8] via-[#3A63F5] to-[#5B7CFF] border border-white/20 rounded-2xl p-6 shadow-lg shadow-[#2F5BE8]/25 relative overflow-hidden">
            <div className="absolute top-0 left-0 w-full h-1 bg-white/40"></div>
            <p className="text-xs font-bold tracking-widest uppercase text-white/75">Total Due</p>
            <p className="mt-2 font-mono text-4xl md:text-5xl font-bold tabular-nums text-white tracking-tight">
              Rs {total.toFixed(2)}
            </p>
          </div>

          <div className="bg-white border border-[#DEE7FF] rounded-xl shadow-[0_2px_12px_rgba(15,27,51,0.06)] flex flex-col flex-1">
            <div className="px-4 py-3 border-b border-[#DEE7FF] bg-[#F7F9FF]">
              <h2 className="text-xs font-bold tracking-wider text-[#47547A] uppercase">Payment Details</h2>
            </div>

            <div className="p-4 space-y-5 flex-1">
              {/* TOGGLE */}
              <div className="flex border border-[#DEE7FF] rounded-xl overflow-hidden bg-[#F7F9FF]">
                <button
                  onClick={() => setPaymentMode("cash")}
                  className={`flex-1 py-2.5 text-xs font-bold uppercase tracking-wider transition-colors ${paymentMode === "cash" ? "bg-[#2F5BE8] text-white" : "text-[#47547A] hover:bg-[#E4EBFF]"}`}
                >
                  Cash
                </button>

                <div className="w-px bg-[#DEE7FF]"></div>

                <button
                  onClick={() => setPaymentMode("card")}
                  className={`flex-1 py-2.5 text-xs font-bold uppercase tracking-wider transition-colors ${paymentMode === "card" ? "bg-[#3A5CEB] text-white" : "text-[#47547A] hover:bg-[#E4EBFF]"}`}
                >
                  Card
                </button>

                <div className="w-px bg-[#DEE7FF]"></div>

                <button
                  onClick={() => {
                    setPaymentMode("credit");
                    if (customers.length === 0) {
                      loadCustomers();
                    }
                  }}
                  className={`flex-1 py-2.5 text-xs font-bold uppercase tracking-wider transition-colors ${paymentMode === "credit" ? "bg-[#2447C7] text-white" : "text-[#47547A] hover:bg-[#E4EBFF]"}`}
                >
                  Credit
                </button>
              </div>

              {/* INVOICE DISCOUNT % */}
              <div>
                <label className="text-xs font-bold tracking-wider text-[#47547A] uppercase block mb-1.5">
                  Invoice Discount (%)
                </label>
                <div className="relative">
                  <input
                    type="number" step="0.01"
                    min="0"
                    max="100"
                    value={invoiceDiscountPercent || ""}
                    onChange={(e) => setInvoiceDiscountPercent(Number(e.target.value))}
                    className="w-full px-3 py-2.5 bg-white border border-[#DEE7FF] rounded-xl text-sm font-bold outline-none focus:border-[#2F5BE8] focus:ring-1 focus:ring-[#2F5BE8] transition-colors"
                    placeholder="0%"
                  />
                  {invoiceDiscountPercent > 0 && (
                    <div className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-bold text-[#2F5BE8] bg-green-50 px-2 py-0.5 rounded-full">
                      - Rs {invoiceDiscountAmount.toFixed(2)}
                    </div>
                  )}
                </div>
              </div>

              {/* CASH / CARD SECTION */}
              {(paymentMode === "cash" || paymentMode === "card") && (
                <div className="space-y-4">
                  <CustomerSelect
                    customers={customers}
                    selectedCustomerId={selectedCustomerId}
                    onSelect={handleCustomerSelect}
                    onAddNew={() => setShowCustomerModal(true)}
                    label="Select Customer (Optional for receipt)"
                    placeholder="-- Select Customer --"
                    showBalance={true}
                  />

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-bold tracking-wider text-[#47547A] uppercase block mb-1.5">
                        Customer Name
                      </label>
                      <input
                        type="text"
                        value={customerNameInput}
                        onChange={(e) => {
                          setCustomerNameInput(e.target.value);
                          setSelectedCustomerId("");
                        }}
                        className="w-full px-3 py-2.5 bg-white border border-[#DEE7FF] rounded-xl text-sm outline-none focus:border-[#2F5BE8] transition-colors"
                        placeholder="Type or select above"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-bold tracking-wider text-[#47547A] uppercase block mb-1.5">
                        Phone No
                      </label>
                      <input
                        type="text"
                        value={customerPhoneInput}
                        onChange={(e) => {
                          setCustomerPhoneInput(e.target.value);
                          setSelectedCustomerId("");
                        }}
                        className="w-full px-3 py-2.5 bg-white border border-[#DEE7FF] rounded-xl text-sm outline-none focus:border-[#2F5BE8] transition-colors"
                        placeholder="Type or select above"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-xs font-bold tracking-wider text-[#47547A] uppercase block mb-1.5">
                      Amount Received
                    </label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[#64719A] font-mono text-sm font-bold">Rs</span>
                      <input
                        type="number" step="0.01"
                        value={cash || ""}
                        onChange={(e) => setCash(Number(e.target.value))}
                        className="w-full pl-9 pr-3 py-2.5 bg-white border border-[#DEE7FF] rounded-xl font-mono text-lg font-bold outline-none focus:border-[#2F5BE8] focus:ring-1 focus:ring-[#2F5BE8] transition-colors"
                        placeholder="0.00"
                      />
                    </div>
                  </div>

                  <div className="flex justify-between items-center bg-[#F7F9FF] border border-[#E5ECFF] p-3 rounded-xl">
                    <span className="text-[#47547A] uppercase tracking-widest text-xs font-bold">Change Due</span>
                    <span className={`font-mono font-bold text-xl ${change >= 0 ? "text-[#2F5BE8]" : "text-red-600"}`}>
                      Rs {change.toFixed(2)}
                    </span>
                  </div>
                </div>
              )}

              {/* CREDIT SECTION */}
              {paymentMode === "credit" && (
                <div className="space-y-4">
                  <CustomerSelect
                    customers={customers}
                    selectedCustomerId={selectedCustomerId}
                    onSelect={handleCustomerSelect}
                    onAddNew={() => setShowCustomerModal(true)}
                    label="Select Customer"
                    placeholder="-- Choose Customer --"
                    showBalance={true}
                  />

                  {selectedCustomerId && (
                    <CustomerOutstandingDisplay customer={selectedCustomer} />
                  )}

                  <div>
                    <label className="text-xs font-bold tracking-wider text-[#47547A] uppercase block mb-1.5">Initial Payment</label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[#64719A] font-mono text-sm font-bold">Rs</span>
                      <input
                        type="number" step="0.01"
                        value={paidAmount || ""}
                        onChange={(e) => setPaidAmount(Number(e.target.value))}
                        className="w-full pl-9 pr-3 py-2.5 bg-white border border-[#DEE7FF] rounded-xl font-mono text-lg font-bold outline-none focus:border-[#2F5BE8] focus:ring-1 focus:ring-[#2F5BE8] transition-colors"
                        placeholder="0.00"
                      />
                    </div>
                  </div>

                  <div className="flex justify-between items-center bg-[#F7F9FF] border border-[#E5ECFF] p-3 rounded-xl">
                    <span className="text-[#47547A] uppercase tracking-widest text-xs font-bold">Remaining Balance</span>
                    <span className={`font-mono font-bold text-xl ${balance > 0 ? "text-red-600" : "text-[#0F1B33]"}`}>
                      Rs {balance.toFixed(2)}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* CHECKOUT BUTTON */}
            <div className="p-4 border-t border-[#DEE7FF] bg-[#F7F9FF] space-y-3">
              <div>
                <label className="text-xs font-bold tracking-wider text-[#47547A] uppercase block mb-1.5">
                  Remark (Optional)
                </label>
                <input
                  type="text"
                  value={saleRemark}
                  onChange={(e) => setSaleRemark(e.target.value)}
                  maxLength={500}
                  className="w-full px-3 py-2.5 bg-white border border-[#DEE7FF] rounded-xl text-sm outline-none focus:border-[#2F5BE8] focus:ring-1 focus:ring-[#2F5BE8] transition-colors"
                  placeholder="Remark to print on the bill (optional)"
                />
              </div>
              <button
                onClick={handleCheckout}
                disabled={items.length === 0 || isSubmitting}
                className={`w-full py-4 text-sm font-bold uppercase tracking-widest rounded-xl transition-colors ${items.length === 0 || isSubmitting ? "bg-[#DEE7FF] text-[#64719A] cursor-not-allowed" : "bg-[#2F5BE8] text-white hover:bg-[#1B39A8] shadow-[0_2px_12px_rgba(15,27,51,0.06)]"}`}
              >
                {isSubmitting ? "Saving..." : "Complete Sale"}
              </button>
            </div>
          </div>
        </div>

        {/* CUSTOMER FORM MODAL */}
        <CustomerFormModal
          isOpen={showCustomerModal}
          onClose={() => setShowCustomerModal(false)}
          onSave={handleCreateCustomer}
          isLoading={isCreatingCustomer}
        />

        {/* PRINT SIZE SELECTION MODAL */}
        {printSizeModal && pendingReceiptData && (
          <div className="fixed inset-0 bg-black/40 backdrop-blur-[2px] flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm p-6 space-y-5">
              <h2 className="text-lg font-bold text-[#0F1B33]">Print Receipt</h2>

              <div>
                <label className="text-xs font-semibold text-[#47547A] block mb-1">
                  Remark (optional)
                </label>
                <input
                  type="text"
                  value={receiptRemark}
                  onChange={(e) => setReceiptRemark(e.target.value)}
                  maxLength={500}
                  placeholder="Type a remark to print on the bill"
                  className="w-full text-sm px-3 py-2 rounded-xl border border-[#DEE7FF] focus:outline-none focus:border-[#2F5BE8]"
                />
              </div>

              <p className="text-sm text-[#47547A]">Choose your printer size:</p>

              <div className="grid grid-cols-2 gap-3">
                <button
                  onClick={() => handlePrintChoice("Thermal")}
                  className="py-3 bg-[#EDF2FF] hover:bg-[#E4EBFF] rounded-xl text-sm font-medium transition"
                >
                  🧾 Thermal
                </button>

                <button
                  onClick={() => handlePrintChoice("A4")}
                  className="py-3 bg-[#2F5BE8] text-white hover:bg-[#2447C7] rounded-xl text-sm font-medium transition"
                >
                  📄 A4 Invoice
                </button>
              </div>

              <button
                onClick={handlePrintComplete}
                className="w-full mt-2 text-sm text-[#64719A] hover:text-[#33405F] transition"
              >
                Skip Printing
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}