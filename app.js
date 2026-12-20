
// =====================================
// 1. إعداد الاتصال بـ Supabase
// =====================================

const SUPABASE_URL = "https://otqhspkhanrdatgzbaqq.supabase.co";
const SUPABASE_KEY = "sb_publishable_8IljIhmgRaO3JCMLNpTyvA_e-xzWXzz";

const { createClient } = supabase;
const db = createClient(SUPABASE_URL, SUPABASE_KEY);


// =====================================
// 2. عناصر الصفحة
// =====================================

const $ = (id) => document.getElementById(id);

const loginSection = $("loginSection");
const dashboard = $("dashboard");
const loginForm = $("loginForm");
const loginMessage = $("loginMessage");
const logoutButton = $("logoutButton");
const mainMenu = $("mainMenu");

let currentUser = null;
let currentPartner = null;

// التحكم في إظهار وإخفاء إجمالي المدفوعات
let isTotalVisible = false;
let actualTotalText = "";
let balanceToggleButton = null;


// =====================================
// 3. أدوات مساعدة
// =====================================

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

function showMessage(element, message, success = false) {
  if (!element) return;
  element.textContent = message;
  element.classList.toggle("success", success);
}

function formatAmount(amount) {
  return Number(amount || 0).toLocaleString("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2
  }) + " جنيه";
}


// =====================================
// إظهار وإخفاء إجمالي المدفوعات
// =====================================

function updateBalanceVisibility() {
  const totalElement = $("totalAmount");
  if (!totalElement) return;

  totalElement.textContent = isTotalVisible
    ? actualTotalText
    : "••••••••";

  if (balanceToggleButton) {
    balanceToggleButton.textContent = isTotalVisible
      ? "إخفاء الرصيد"
      : "إظهار الرصيد";
  }
}

function setupBalanceToggle() {
  const totalElement = $("totalAmount");

  if (!totalElement || balanceToggleButton) return;

  balanceToggleButton = document.createElement("button");
  balanceToggleButton.type = "button";
  balanceToggleButton.textContent = "إظهار الرصيد";

  balanceToggleButton.style.cssText = `
    margin: 8px;
    padding: 8px 16px;
    border: 1px solid #c5a45b;
    border-radius: 8px;
    background: #123b35;
    color: white;
    font-size: 14px;
    cursor: pointer;
  `;

  totalElement.insertAdjacentElement("afterend", balanceToggleButton);

  balanceToggleButton.addEventListener("click", () => {
    isTotalVisible = !isTotalVisible;
    updateBalanceVisibility();
  });

  updateBalanceVisibility();
}


function getToday() {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60000;

  return new Date(now.getTime() - offset)
    .toISOString()
    .split("T")[0];
}

function setButtonLoading(button, loading, originalText) {
  if (!button) return;

  button.disabled = loading;

  if (loading) {
    button.dataset.originalText = button.textContent;
    button.textContent = "جارٍ الحفظ...";
  } else {
    button.textContent =
      originalText || button.dataset.originalText || "حفظ";
  }
}

function makeFileName(file) {
  const allowedExtensions = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "application/pdf": "pdf"
  };

  const ext = allowedExtensions[file.type];

  if (!ext) throw new Error("نوع الملف غير مسموح به.");

  return `${currentUser.id}/${crypto.randomUUID()}.${ext}`;
}

function validateReceipt(file) {
  if (!file) return;

  const allowedTypes = [
    "image/jpeg",
    "image/png",
    "image/webp",
    "application/pdf"
  ];

  if (!allowedTypes.includes(file.type)) {
    throw new Error("الملف يجب أن يكون صورة أو PDF.");
  }

  if (file.size > 5 * 1024 * 1024) {
    throw new Error("حجم الإيصال يجب ألا يتجاوز 5 ميجابايت.");
  }
}

async function uploadReceipt(file) {
  if (!file) return null;

  validateReceipt(file);
  const path = makeFileName(file);

  const { error } = await db.storage
    .from("payment-receipts")
    .upload(path, file, {
      cacheControl: "3600",
      upsert: false,
      contentType: file.type
    });

  if (error) throw error;
  return path;
}

async function getReceiptURL(path) {
  if (!path) return null;

  const { data, error } = await db.storage
    .from("payment-receipts")
    .createSignedUrl(path, 300);

  if (error) {
    console.error("Receipt URL error:", error);
    return null;
  }

  return data?.signedUrl || null;
}

async function deleteReceipt(path) {
  if (!path) return;

  const { error } = await db.storage
    .from("payment-receipts")
    .remove([path]);

  if (error) console.error("Receipt deletion error:", error);
}

function receiptHTML(url) {
  if (!url) return "";

  return `
    <a class="receipt-link"
       href="${escapeHTML(url)}"
       target="_blank"
       rel="noopener noreferrer">
      📎 عرض الإيصال
    </a>
  `;
}


// =====================================
// 4. تسجيل الدخول والخروج
// =====================================

function showLogin() {
  loginSection.hidden = false;
  dashboard.hidden = true;

  currentUser = null;
  currentPartner = null;

  isTotalVisible = false;
  actualTotalText = "";
  updateBalanceVisibility();
}

function showDashboard() {
  loginSection.hidden = true;
  dashboard.hidden = false;
  showMainMenu();
}

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const email = $("email").value.trim();
  const password = $("password").value;
  const button = loginForm.querySelector('button[type="submit"]');

  showMessage(loginMessage, "");
  setButtonLoading(button, true);

  try {
    const { data, error } = await db.auth.signInWithPassword({
      email,
      password
    });

    if (error) throw error;

    currentUser = data.user;
    showDashboard();

  } catch (error) {
    showMessage(loginMessage, error.message || "تعذر تسجيل الدخول.");
  } finally {
    setButtonLoading(button, false, "تسجيل الدخول");
  }
});

logoutButton.addEventListener("click", async () => {
  const confirmed = confirm("هل تريد تسجيل الخروج؟");
  if (!confirmed) return;

  const { error } = await db.auth.signOut();

  if (error) {
    alert("حدث خطأ أثناء تسجيل الخروج: " + error.message);
  }
});

db.auth.onAuthStateChange((event) => {
  if (event === "SIGNED_OUT") showLogin();
});

async function checkSession() {
  const { data, error } = await db.auth.getSession();

  if (error) {
    console.error(error);
    showLogin();
    return;
  }

  if (data.session?.user) {
    currentUser = data.session.user;
    showDashboard();
  } else {
    showLogin();
  }
}


// =====================================
// 5. القائمة الرئيسية والتنقل
// =====================================

function showMainMenu() {
  mainMenu.hidden = false;

  document.querySelectorAll(".app-section").forEach((section) => {
    section.hidden = true;
  });
}

function openSection(sectionId) {
  mainMenu.hidden = true;

  document.querySelectorAll(".app-section").forEach((section) => {
    section.hidden = section.id !== sectionId;
  });

  if (sectionId === "equipmentSection") loadEquipment();
  if (sectionId === "vehiclesSection") loadVehicles();
  if (sectionId === "partnersSection") loadPartner();
  if (sectionId === "paymentsSection") loadPayments();
}

document.querySelectorAll(".menu-card").forEach((button) => {
  button.addEventListener("click", () => {
    openSection(button.dataset.section);
  });
});

document.querySelectorAll(".backToMenuButton").forEach((button) => {
  button.addEventListener("click", showMainMenu);
});


// =====================================
// 6. قسم المعدات
// =====================================

const equipmentForm = $("equipmentForm");
const equipmentList = $("equipmentList");

async function loadEquipment() {
  equipmentList.innerHTML = "<p>جارٍ تحميل المعدات...</p>";

  const { data, error } = await db
    .from("project_equipment")
    .select("*")
    .eq("user_id", currentUser.id)
    .order("created_at", { ascending: false });

  if (error) {
    equipmentList.innerHTML = "<p>تعذر تحميل المعدات.</p>";
    console.error(error);
    return;
  }

  renderEquipment(data || []);
}

function renderEquipment(items) {
  if (!items.length) {
    equipmentList.innerHTML = "<p>لا توجد معدات مسجلة حتى الآن.</p>";
    return;
  }

  equipmentList.innerHTML = items.map((item) => `
    <div class="record-item">
      <h4>${escapeHTML(item.name)}</h4>
      <p class="record-price">السعر: ${formatAmount(item.price)}</p>
      <p>الوصف: ${escapeHTML(item.description || "لا يوجد وصف")}</p>
      <div class="record-actions">
        <button type="button" class="edit-record-btn"
          data-id="${escapeHTML(item.id)}">تعديل</button>
        <button type="button" class="delete-record-btn"
          data-id="${escapeHTML(item.id)}">حذف</button>
      </div>
    </div>
  `).join("");
}

equipmentForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const name = $("equipmentName").value.trim();
  const price = Number($("equipmentPrice").value);
  const description = $("equipmentDescription").value.trim();

  if (!name || !Number.isFinite(price) || price < 0) {
    showMessage($("equipmentMessage"), "راجع الاسم والسعر.");
    return;
  }

  const button = equipmentForm.querySelector('button[type="submit"]');
  setButtonLoading(button, true);

  try {
    const { error } = await db.from("project_equipment").insert({
      user_id: currentUser.id,
      name,
      price,
      description
    });

    if (error) throw error;

    equipmentForm.reset();
    showMessage($("equipmentMessage"), "تمت إضافة المعدة بنجاح.", true);
    await loadEquipment();

  } catch (error) {
    showMessage($("equipmentMessage"), error.message);
  } finally {
    setButtonLoading(button, false, "إضافة المعدة");
  }
});

equipmentList.addEventListener("click", async (event) => {
  const editButton = event.target.closest(".edit-record-btn");
  const deleteButton = event.target.closest(".delete-record-btn");

  if (!editButton && !deleteButton) return;

  const id = (editButton || deleteButton).dataset.id;

  if (editButton) {
    const { data: item, error } = await db
      .from("project_equipment")
      .select("*")
      .eq("id", id)
      .eq("user_id", currentUser.id)
      .single();

    if (error || !item) {
      alert("تعذر العثور على المعدة.");
      return;
    }

    const name = prompt("اسم المعدة:", item.name);
    if (name === null) return;

    const priceInput = prompt("السعر:", item.price);
    if (priceInput === null) return;

    const description = prompt("الوصف:", item.description || "");
    if (description === null) return;

    const price = Number(priceInput);

    if (!name.trim() || !Number.isFinite(price) || price < 0) {
      alert("البيانات غير صحيحة.");
      return;
    }

    const { error: updateError } = await db
      .from("project_equipment")
      .update({
        name: name.trim(),
        price,
        description: description.trim()
      })
      .eq("id", id)
      .eq("user_id", currentUser.id);

    if (updateError) {
      alert(updateError.message);
      return;
    }

    await loadEquipment();
  }

  if (deleteButton) {
    if (!confirm("هل تريد حذف هذه المعدة؟")) return;

    const { error } = await db
      .from("project_equipment")
      .delete()
      .eq("id", id)
      .eq("user_id", currentUser.id);

    if (error) {
      alert(error.message);
      return;
    }

    await loadEquipment();
  }
});


// =====================================
// 7. قسم السيارات
// =====================================

const vehicleForm = $("vehicleForm");
const vehiclesList = $("vehiclesList");

async function loadVehicles() {
  vehiclesList.innerHTML = "<p>جارٍ تحميل السيارات...</p>";

  const { data, error } = await db
    .from("project_vehicles")
    .select("*")
    .eq("user_id", currentUser.id)
    .order("created_at", { ascending: false });

  if (error) {
    vehiclesList.innerHTML = "<p>تعذر تحميل السيارات.</p>";
    console.error(error);
    return;
  }

  renderVehicles(data || []);
}

function renderVehicles(items) {
  if (!items.length) {
    vehiclesList.innerHTML = "<p>لا توجد سيارات مسجلة حتى الآن.</p>";
    return;
  }

  vehiclesList.innerHTML = items.map((item) => `
    <div class="record-item">
      <h4>${escapeHTML(item.name)}</h4>
      <p class="record-price">السعر: ${formatAmount(item.price)}</p>
      <p>الوصف: ${escapeHTML(item.description || "لا يوجد وصف")}</p>
      <div class="record-actions">
        <button type="button" class="edit-record-btn"
          data-id="${escapeHTML(item.id)}">تعديل</button>
        <button type="button" class="delete-record-btn"
          data-id="${escapeHTML(item.id)}">حذف</button>
      </div>
    </div>
  `).join("");
}

vehicleForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const name = $("vehicleName").value.trim();
  const price = Number($("vehiclePrice").value);
  const description = $("vehicleDescription").value.trim();

  if (!name || !Number.isFinite(price) || price < 0) {
    showMessage($("vehicleMessage"), "راجع الاسم والسعر.");
    return;
  }

  const button = vehicleForm.querySelector('button[type="submit"]');
  setButtonLoading(button, true);

  try {
    const { error } = await db.from("project_vehicles").insert({
      user_id: currentUser.id,
      name,
      price,
      description
    });

    if (error) throw error;

    vehicleForm.reset();
    showMessage($("vehicleMessage"), "تمت إضافة السيارة بنجاح.", true);
    await loadVehicles();

  } catch (error) {
    showMessage($("vehicleMessage"), error.message);
  } finally {
    setButtonLoading(button, false, "إضافة السيارة");
  }
});

vehiclesList.addEventListener("click", async (event) => {
  const editButton = event.target.closest(".edit-record-btn");
  const deleteButton = event.target.closest(".delete-record-btn");

  if (!editButton && !deleteButton) return;

  const id = (editButton || deleteButton).dataset.id;

  if (editButton) {
    const { data: item, error } = await db
      .from("project_vehicles")
      .select("*")
      .eq("id", id)
      .eq("user_id", currentUser.id)
      .single();

    if (error || !item) {
      alert("تعذر العثور على السيارة.");
      return;
    }

    const name = prompt("اسم السيارة:", item.name);
    if (name === null) return;

    const priceInput = prompt("السعر:", item.price);
    if (priceInput === null) return;

    const description = prompt("الوصف:", item.description || "");
    if (description === null) return;

    const price = Number(priceInput);

    if (!name.trim() || !Number.isFinite(price) || price < 0) {
      alert("البيانات غير صحيحة.");
      return;
    }

    const { error: updateError } = await db
      .from("project_vehicles")
      .update({
        name: name.trim(),
        price,
        description: description.trim()
      })
      .eq("id", id)
      .eq("user_id", currentUser.id);

    if (updateError) {
      alert(updateError.message);
      return;
    }

    await loadVehicles();
  }

  if (deleteButton) {
    if (!confirm("هل تريد حذف هذه السيارة؟")) return;

    const { error } = await db
      .from("project_vehicles")
      .delete()
      .eq("id", id)
      .eq("user_id", currentUser.id);

    if (error) {
      alert(error.message);
      return;
    }

    await loadVehicles();
  }
});


// =====================================
// 8. قسم الشريك
// =====================================

const partnerSetupForm = $("partnerSetupForm");
const partnerPaymentForm = $("partnerPaymentForm");
const partnerPaymentsList = $("partnerPaymentsList");

async function loadPartner() {
  $("partnerSetupCard").hidden = true;
  $("partnerContent").hidden = true;

  partnerPaymentsList.innerHTML = "<p>جارٍ تحميل بيانات الشريك...</p>";

  const { data, error } = await db
    .from("project_partners")
    .select("*")
    .eq("user_id", currentUser.id)
    .maybeSingle();

  if (error) {
    partnerPaymentsList.innerHTML = "<p>تعذر تحميل بيانات الشريك.</p>";
    console.error(error);
    return;
  }

  currentPartner = data;

  if (!currentPartner) {
    $("partnerSetupCard").hidden = false;
    partnerPaymentsList.innerHTML = "";
    return;
  }

  $("partnerSetupCard").hidden = true;
  $("partnerContent").hidden = false;
  $("partnerDisplayName").textContent = currentPartner.name;

  if (!$("partnerPaymentDate").value) {
    $("partnerPaymentDate").value = getToday();
  }

  await loadPartnerPayments();
}

partnerSetupForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const name = $("partnerName").value.trim();

  if (!name) {
    showMessage($("partnerSetupMessage"), "اكتب اسم الشريك.");
    return;
  }

  const button = partnerSetupForm.querySelector('button[type="submit"]');
  setButtonLoading(button, true);

  try {
    const { error } = await db.from("project_partners").insert({
      user_id: currentUser.id,
      name
    });

    if (error) throw error;

    partnerSetupForm.reset();
    showMessage($("partnerSetupMessage"), "تم حفظ بيانات الشريك بنجاح.", true);
    await loadPartner();

  } catch (error) {
    showMessage($("partnerSetupMessage"), error.message);
  } finally {
    setButtonLoading(button, false, "حفظ بيانات الشريك");
  }
});


// =====================================
// 9. تحميل مدفوعات الشريك
// =====================================

async function loadPartnerPayments() {
  if (!currentPartner) return;

  partnerPaymentsList.innerHTML = "<p>جارٍ تحميل الدفعات...</p>";

  const { data, error } = await db
    .from("partner_payments")
    .select("*")
    .eq("user_id", currentUser.id)
    .eq("partner_id", currentPartner.id)
    .order("payment_date", { ascending: false });

  if (error) {
    partnerPaymentsList.innerHTML = "<p>تعذر تحميل دفعات الشريك.</p>";
    console.error(error);
    return;
  }

  const payments = data || [];

  const total = payments.reduce(
    (sum, item) => sum + Number(item.amount || 0),
    0
  );

 actualPartnerTotalText = formatAmount(total);

const partnerTotal = $("partnerTotal");

if (!window.partnerTotalHidden) {
  window.partnerTotalHidden = true;

  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.textContent = "إظهار الرصيد";

  toggle.style.cssText = `
    margin: 8px;
    padding: 8px 16px;
    border: 1px solid #c5a45b;
    border-radius: 8px;
    background: #123b35;
    color: white;
    cursor: pointer;
  `;

  partnerTotal.insertAdjacentElement("afterend", toggle);

  toggle.addEventListener("click", () => {
    window.partnerTotalHidden = !window.partnerTotalHidden;
    toggle.textContent = window.partnerTotalHidden
      ? "إظهار الرصيد"
      : "إخفاء الرصيد";

    partnerTotal.textContent = window.partnerTotalHidden
      ? "••••••••"
      : actualPartnerTotalText;
  });
}

partnerTotal.textContent = window.partnerTotalHidden
  ? "••••••••"
  : actualPartnerTotalText;

  if (!payments.length) {
    partnerPaymentsList.innerHTML = "<p>لا توجد دفعات مسجلة للشريك حتى الآن.</p>";
    return;
  }

  const cards = await Promise.all(payments.map(async (item) => {
    const receiptURL = await getReceiptURL(item.receipt_path);

    return `
      <div class="payment-item">
        <h4>دفعة الشريك</h4>
        <p class="payment-amount">المبلغ: ${formatAmount(item.amount)}</p>
        <p>التاريخ: ${escapeHTML(item.payment_date)}</p>
        <p>البيان: ${escapeHTML(item.description || "بدون بيان")}</p>
        ${receiptHTML(receiptURL)}
        <div class="record-actions">
          <button type="button" class="edit-partner-payment-btn"
            data-id="${escapeHTML(item.id)}">تعديل</button>
          <button type="button" class="delete-partner-payment-btn"
            data-id="${escapeHTML(item.id)}">حذف</button>
        </div>
      </div>
    `;
  }));

  partnerPaymentsList.innerHTML = cards.join("");
}


// =====================================
// 10. إضافة دفعة للشريك
// =====================================

partnerPaymentForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  if (!currentPartner) {
    showMessage($("partnerPaymentMessage"), "سجل بيانات الشريك أولاً.");
    return;
  }

  const amount = Number($("partnerAmount").value);
  const paymentDate = $("partnerPaymentDate").value;
  const description = $("partnerDescription").value.trim();
  const file = $("partnerReceipt").files[0];

  if (!Number.isFinite(amount) || amount <= 0 || !paymentDate) {
    showMessage($("partnerPaymentMessage"), "راجع المبلغ والتاريخ.");
    return;
  }

  const button = partnerPaymentForm.querySelector('button[type="submit"]');
  setButtonLoading(button, true);

  let uploadedPath = null;

  try {
    validateReceipt(file);

    if (file) uploadedPath = await uploadReceipt(file);

    const { error } = await db.from("partner_payments").insert({
      user_id: currentUser.id,
      partner_id: currentPartner.id,
      amount,
      payment_date: paymentDate,
      description,
      receipt_path: uploadedPath
    });

    if (error) throw error;

    partnerPaymentForm.reset();
    $("partnerPaymentDate").value = getToday();

    showMessage($("partnerPaymentMessage"), "تمت إضافة دفعة الشريك بنجاح.", true);
    await loadPartnerPayments();

  } catch (error) {
    if (uploadedPath) await deleteReceipt(uploadedPath);
    showMessage($("partnerPaymentMessage"), error.message);
  } finally {
    setButtonLoading(button, false, "إضافة دفعة الشريك");
  }
});


// =====================================
// 11. تعديل وحذف دفعات الشريك
// =====================================

partnerPaymentsList.addEventListener("click", async (event) => {
  const editButton = event.target.closest(".edit-partner-payment-btn");
  const deleteButton = event.target.closest(".delete-partner-payment-btn");

  if (!editButton && !deleteButton) return;

  const id = (editButton || deleteButton).dataset.id;

  if (editButton) {
    const { data: item, error } = await db
      .from("partner_payments")
      .select("*")
      .eq("id", id)
      .eq("user_id", currentUser.id)
      .eq("partner_id", currentPartner.id)
      .single();

    if (error || !item) {
      alert("تعذر العثور على الدفعة.");
      return;
    }

    const amountInput = prompt("المبلغ:", item.amount);
    if (amountInput === null) return;

    const date = prompt("التاريخ بصيغة YYYY-MM-DD:", item.payment_date);
    if (date === null) return;

    const description = prompt("البيان:", item.description || "");
    if (description === null) return;

    const amount = Number(amountInput);

    if (!Number.isFinite(amount) || amount <= 0 || !date.trim()) {
      alert("البيانات غير صحيحة.");
      return;
    }

    const { error: updateError } = await db
      .from("partner_payments")
      .update({
        amount,
        payment_date: date.trim(),
        description: description.trim()
      })
      .eq("id", id)
      .eq("user_id", currentUser.id)
      .eq("partner_id", currentPartner.id);

    if (updateError) {
      alert(updateError.message);
      return;
    }

    await loadPartnerPayments();
  }

  if (deleteButton) {
    if (!confirm("هل تريد حذف دفعة الشريك والإيصال المرتبط بها؟")) return;

    const { data: item, error: findError } = await db
      .from("partner_payments")
      .select("receipt_path")
      .eq("id", id)
      .eq("user_id", currentUser.id)
      .eq("partner_id", currentPartner.id)
      .single();

    if (findError || !item) {
      alert("تعذر العثور على الدفعة.");
      return;
    }

    const { error } = await db
      .from("partner_payments")
      .delete()
      .eq("id", id)
      .eq("user_id", currentUser.id)
      .eq("partner_id", currentPartner.id);

    if (error) {
      alert(error.message);
      return;
    }

    if (item.receipt_path) await deleteReceipt(item.receipt_path);
    await loadPartnerPayments();
  }
});


// =====================================
// 12. قسم المدفوعات القديمة
// =====================================

let allPayments = [];

const paymentForm = $("paymentForm");
const paymentsList = $("paymentsList");
const paymentFormContainer = $("paymentFormContainer");

$("togglePaymentFormButton").addEventListener("click", () => {
  paymentFormContainer.hidden = !paymentFormContainer.hidden;

  if (!paymentFormContainer.hidden && !$("paymentDate").value) {
    $("paymentDate").value = getToday();
  }
});

async function loadPayments() {
  paymentsList.innerHTML = "<p>جارٍ تحميل المدفوعات...</p>";

  const { data, error } = await db
    .from("payments")
    .select("*")
    .eq("user_id", currentUser.id)
    .order("payment_date", { ascending: false });

  if (error) {
    paymentsList.innerHTML = "<p>تعذر تحميل المدفوعات.</p>";
    console.error(error);
    return;
  }

  allPayments = data || [];

  const total = allPayments.reduce(
    (sum, item) => sum + Number(item.amount || 0),
    0
  );

  // حفظ الإجمالي وتحديث عرضه حسب حالة الإخفاء أو الإظهار
  actualTotalText = formatAmount(total);
  updateBalanceVisibility();

  await renderPayments();
}

async function renderPayments() {
  if (!allPayments.length) {
    paymentsList.innerHTML = "<p>لا توجد مدفوعات مسجلة حتى الآن.</p>";
    return;
  }

  const cards = await Promise.all(allPayments.map(async (item) => {
    const receiptURL = await getReceiptURL(item.receipt_path);

    return `
      <div class="payment-item">
        <h4>دفعة مالية</h4>
        <p class="payment-amount">المبلغ: ${formatAmount(item.amount)}</p>
        <p>التاريخ: ${escapeHTML(item.payment_date)}</p>
        <p>البيان: ${escapeHTML(item.description || "بدون بيان")}</p>
        ${receiptHTML(receiptURL)}
        <div class="record-actions">
          <button type="button" class="edit-payment-btn"
            data-id="${escapeHTML(item.id)}">تعديل</button>
          <button type="button" class="delete-payment-btn"
            data-id="${escapeHTML(item.id)}">حذف</button>
        </div>
      </div>
    `;
  }));

  paymentsList.innerHTML = cards.join("");
}


// =====================================
// 13. إضافة دفعة قديمة
// =====================================

paymentForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const amount = Number($("amount").value);
  const paymentDate = $("paymentDate").value;
  const description = $("description").value.trim();
  const file = $("receipt").files[0];

  if (!Number.isFinite(amount) || amount <= 0 || !paymentDate) {
    showMessage($("paymentMessage"), "راجع المبلغ والتاريخ.");
    return;
  }

  const button = paymentForm.querySelector('button[type="submit"]');
  setButtonLoading(button, true);

  let uploadedPath = null;

  try {
    validateReceipt(file);

    if (file) uploadedPath = await uploadReceipt(file);

    const { error } = await db.from("payments").insert({
      user_id: currentUser.id,
      amount,
      payment_date: paymentDate,
      description,
      receipt_path: uploadedPath
    });

    if (error) throw error;

    paymentForm.reset();
    $("paymentDate").value = getToday();

    showMessage($("paymentMessage"), "تم حفظ الدفعة بنجاح.", true);
    paymentFormContainer.hidden = true;

    await loadPayments();

  } catch (error) {
    if (uploadedPath) await deleteReceipt(uploadedPath);
    showMessage($("paymentMessage"), error.message);
  } finally {
    setButtonLoading(button, false, "حفظ الدفعة");
  }
});


// =====================================
// 14. تعديل وحذف المدفوعات القديمة
// =====================================

paymentsList.addEventListener("click", async (event) => {
  const editButton = event.target.closest(".edit-payment-btn");
  const deleteButton = event.target.closest(".delete-payment-btn");

  if (!editButton && !deleteButton) return;

  const id = (editButton || deleteButton).dataset.id;

  if (editButton) {
    const { data: item, error } = await db
      .from("payments")
      .select("*")
      .eq("id", id)
      .eq("user_id", currentUser.id)
      .single();

    if (error || !item) {
      alert("تعذر العثور على الدفعة.");
      return;
    }

    const amountInput = prompt("المبلغ:", item.amount);
    if (amountInput === null) return;

    const date = prompt("التاريخ بصيغة YYYY-MM-DD:", item.payment_date);
    if (date === null) return;

    const description = prompt("البيان:", item.description || "");
    if (description === null) return;

    const amount = Number(amountInput);

    if (!Number.isFinite(amount) || amount <= 0 || !date.trim()) {
      alert("البيانات غير صحيحة.");
      return;
    }

    const { error: updateError } = await db
      .from("payments")
      .update({
        amount,
        payment_date: date.trim(),
        description: description.trim()
      })
      .eq("id", id)
      .eq("user_id", currentUser.id);

    if (updateError) {
      alert(updateError.message);
      return;
    }

    await loadPayments();
  }

  if (deleteButton) {
    if (!confirm("هل تريد حذف هذه الدفعة والإيصال المرتبط بها؟")) return;

    const { data: item, error: findError } = await db
      .from("payments")
      .select("receipt_path")
      .eq("id", id)
      .eq("user_id", currentUser.id)
      .single();

    if (findError || !item) {
      alert("تعذر العثور على الدفعة.");
      return;
    }

    const { error } = await db
      .from("payments")
      .delete()
      .eq("id", id)
      .eq("user_id", currentUser.id);

    if (error) {
      alert(error.message);
      return;
    }

    if (item.receipt_path) await deleteReceipt(item.receipt_path);
    await loadPayments();
  }
});


// =====================================
// 15. الطباعة
// =====================================

$("printButton").addEventListener("click", () => {
  window.print();
});

$("printPartnerButton").addEventListener("click", () => {
  window.print();
});


// =====================================
// 16. بدء تشغيل الموقع
// =====================================

if (!$("paymentDate").value) {
  $("paymentDate").value = getToday();
}

if (!$("partnerPaymentDate").value) {
  $("partnerPaymentDate").value = getToday();
}

// إنشاء زر إظهار وإخفاء الرصيد
setupBalanceToggle();

checkSession();
