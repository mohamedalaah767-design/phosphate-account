
// =====================================
// إعداد الاتصال بمشروع Supabase
// =====================================

const SUPABASE_URL = "https://otqhspkhanrdatgzbaqq.supabase.co";
const SUPABASE_KEY = "sb_publishable_8IljIhmgRaO3JCMLNpTyvA_e-xzWXzz";

const { createClient } = supabase;

const db = createClient(SUPABASE_URL, SUPABASE_KEY);

// =====================================
// عناصر الصفحة
// =====================================

const loginSection = document.getElementById("loginSection");
const dashboard = document.getElementById("dashboard");

const loginForm = document.getElementById("loginForm");
const paymentForm = document.getElementById("paymentForm");

const loginMessage = document.getElementById("loginMessage");
const paymentMessage = document.getElementById("paymentMessage");

const totalAmount = document.getElementById("totalAmount");
const paymentsList = document.getElementById("paymentsList");

const logoutButton = document.getElementById("logoutButton");
const printButton = document.getElementById("printButton");

let currentUser = null;
let allPayments = [];

// =====================================
// رسائل الصفحة
// =====================================

function showMessage(element, message, success = false) {
  element.textContent = message;
  element.style.color = success ? "#17634f" : "#a83d3d";
}

// =====================================
// حماية النصوص المعروضة
// =====================================

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

// =====================================
// عرض واجهة تسجيل الدخول
// =====================================

function showLogin() {
  loginSection.hidden = false;
  dashboard.hidden = true;
  currentUser = null;
}

// =====================================
// عرض لوحة التحكم
// =====================================

function showDashboard(user) {
  currentUser = user;
  loginSection.hidden = true;
  dashboard.hidden = false;
}

// =====================================
// تسجيل الدخول
// =====================================

loginForm.addEventListener("submit", async function(event) {
  event.preventDefault();

  showMessage(loginMessage, "جاري تسجيل الدخول...");

  const email = document.getElementById("email").value.trim();
  const password = document.getElementById("password").value;

  const { data, error } = await db.auth.signInWithPassword({
    email,
    password
  });

  if (error) {
    showMessage(loginMessage, "تعذر تسجيل الدخول. راجع البريد وكلمة المرور.");
    return;
  }

  showDashboard(data.user);
  await loadPayments();
});

// =====================================
// تسجيل الخروج
// =====================================

logoutButton.addEventListener("click", async function() {
  const { error } = await db.auth.signOut();

  if (error) {
    alert("تعذر تسجيل الخروج.");
    return;
  }

  loginForm.reset();
  showLogin();
});

// =====================================
// تحميل المدفوعات
// =====================================

async function loadPayments() {
  if (!currentUser) return;

  paymentsList.textContent = "جاري تحميل المدفوعات...";

  const { data, error } = await db
    .from("payments")
    .select("*")
    .eq("user_id", currentUser.id)
    .order("payment_date", { ascending: false });

  if (error) {
    paymentsList.textContent = "حدث خطأ أثناء تحميل المدفوعات.";
    console.error(error);
    return;
  }
allPayments = data || [];
  let total = 0;

  for (const payment of data) {
    total += Number(payment.amount);
  }

  totalAmount.textContent =
    total.toLocaleString("ar-EG", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }) + " جنيه";

  if (data.length === 0) {
    paymentsList.textContent = "لا توجد مدفوعات مسجلة حتى الآن.";
    return;
  }

  const items = await Promise.all(data.map(async payment => {
    let receiptHTML = "";

    if (payment.receipt_path) {
      const { data: signedData, error: signedError } =
        await db.storage
          .from("payment-receipts")
          .createSignedUrl(payment.receipt_path, 300);

      if (!signedError && signedData?.signedUrl) {
        receiptHTML = `
          <p>
            <a href="${escapeHTML(signedData.signedUrl)}"
               target="_blank" rel="noopener noreferrer">
              عرض الإيصال
            </a>
          </p>
        `;
      }
    }

    return `
      <div class="payment-item">
        <p><strong>المبلغ:</strong>
          ${Number(payment.amount).toLocaleString("en-US")} جنيه
        </p>
        <p><strong>التاريخ:</strong>
          ${escapeHTML(payment.payment_date)}
        </p>
        <p><strong>الوصف:</strong>
          ${escapeHTML(payment.description || "بدون وصف")}
        </p>
        ${receiptHTML}
       <button type="button" class="edit-payment-btn" data-id="${escapeHTML(payment.id)}">تعديل الدفعة</button>

<button type="button" class="delete-payment-btn" data-id="${escapeHTML(payment.id)}">حذف الدفعة</button>
      </div>
    `;
  }));

  paymentsList.innerHTML = items.join("");
paymentsList.querySelectorAll(".edit-payment-btn").forEach(button => {
  button.addEventListener("click", async () => {
    const payment = allPayments.find(p => p.id === button.dataset.id);
console.log("Receipt path:", payment?.receipt_path);
    if (!payment) return;

    const newAmount = prompt("اكتب المبلغ الجديد:", payment.amount);
    if (newAmount === null) return;

    const amount = Number(newAmount);

    if (!Number.isFinite(amount) || amount <= 0) {
      alert("اكتب مبلغ صحيح أكبر من صفر.");
      return;
    }

    const newDate = prompt("اكتب التاريخ الجديد (YYYY-MM-DD):", payment.payment_date);
    if (newDate === null) return;

    const newDescription = prompt("اكتب الوصف الجديد:", payment.description || "");
    if (newDescription === null) return;

    const { error } = await db
      .from("payments")
      .update({
        amount: amount,
        payment_date: newDate,
        description: newDescription
      })
      .eq("id", payment.id)
      .eq("user_id", currentUser.id);

    if (error) {
      alert("تعذر تعديل الدفعة.");
      console.error(error);
      return;
    }

           alert("تم تعديل الدفعة بنجاح.");
    await loadPayments();
  });
});
 paymentsList.querySelectorAll(".delete-payment-btn").forEach(button => {
  button.addEventListener("click", async () => {
    const payment = allPayments.find(p => p.id === button.dataset.id);

    if (!payment) return;

    const confirmed = confirm("هل أنت متأكد من حذف هذه الدفعة؟");
    if (!confirmed) return;

    const { error } = await db
      .from("payments")
      .delete()
      .eq("id", payment.id)
      .eq("user_id", currentUser.id);

    if (error) {
      alert("تعذر حذف الدفعة.");
      console.error(error);
      return;
    }

    if (payment.receipt_path) {
      const { error: receiptError } = await db.storage
        .from("payment-receipts")
        .remove([payment.receipt_path]);

      if (receiptError) {
        alert("تم حذف الدفعة، لكن تعذر حذف الإيصال.");
        console.error(receiptError);
        await loadPayments();
        return;
      }
    }

    alert("تم حذف الدفعة والإيصال بنجاح.");
    await loadPayments();
  });
});
}
// =====================================
// إضافة دفعة جديدة
// =====================================

paymentForm.addEventListener("submit", async function(event) {
  event.preventDefault();

  if (!currentUser) {
    showMessage(paymentMessage, "سجل الدخول أولاً.");
    return;
  }

  const amount = Number(document.getElementById("amount").value);
  const paymentDate = document.getElementById("paymentDate").value;
  const description = document.getElementById("description").value.trim();
  const receiptFile = document.getElementById("receipt").files[0];

  if (!Number.isFinite(amount) || amount <= 0) {
    showMessage(paymentMessage, "اكتب مبلغاً صحيحاً أكبر من صفر.");
    return;
  }

  if (!paymentDate) {
    showMessage(paymentMessage, "اختار تاريخ الدفع.");
    return;
  }

  if (receiptFile && receiptFile.size > 5 * 1024 * 1024) {
    showMessage(paymentMessage, "حجم الإيصال يجب ألا يتجاوز 5 ميجابايت.");
    return;
  }

  if (receiptFile &&
      !["image/jpeg", "image/png", "image/webp", "application/pdf"]
        .includes(receiptFile.type)) {
    showMessage(paymentMessage, "ارفع صورة أو ملف PDF فقط.");
    return;
  }

  const submitButton = paymentForm.querySelector('button[type="submit"]');
  submitButton.disabled = true;

  showMessage(paymentMessage, "جاري حفظ الدفعة...");

  let receiptPath = null;

  // رفع الإيصال إلى Storage
  if (receiptFile) {
    const safeExtension = receiptFile.name.split(".").pop()
      .toLowerCase().replace(/[^a-z0-9]/g, "");

    const fileName = crypto.randomUUID() + "." + safeExtension;

    receiptPath = `${currentUser.id}/${fileName}`;

    const { error: uploadError } = await db.storage
      .from("payment-receipts")
      .upload(receiptPath, receiptFile, {
        contentType: receiptFile.type,
        upsert: false
      });

    if (uploadError) {
      showMessage(paymentMessage, "فشل رفع الإيصال.");
      console.error(uploadError);
      submitButton.disabled = false;
      return;
    }
  }

  // حفظ بيانات الدفعة
  const { error: insertError } = await db
    .from("payments")
    .insert({
      user_id: currentUser.id,
      amount: amount,
      payment_date: paymentDate,
      description: description,
      receipt_path: receiptPath
    });

  if (insertError) {
    showMessage(paymentMessage, "تعذر حفظ الدفعة.");
    console.error(insertError);
    submitButton.disabled = false;
    return;
  }

  paymentForm.reset();

  showMessage(paymentMessage, "تم حفظ الدفعة بنجاح.", true);

  await loadPayments();

  submitButton.disabled = false;
});

// =====================================
// طباعة كشف الحساب وحفظه PDF
// =====================================

printButton.addEventListener("click", function() {
  if (!currentUser) return;
  window.print();
});

// =====================================
// استعادة جلسة تسجيل الدخول
// =====================================

async function checkSession() {
  const { data, error } = await db.auth.getSession();

  if (error) {
    showLogin();
    return;
  }

  if (data.session) {
    showDashboard(data.session.user);
    await loadPayments();
  } else {
    showLogin();
  }
}

db.auth.onAuthStateChange((event, session) => {
  if (event === "SIGNED_OUT") {
    showLogin();
  }
});

checkSession();
const togglePaymentButton = document.getElementById("togglePaymentFormButton");
const paymentFormContainer = document.getElementById("paymentFormContainer");

if (togglePaymentButton && paymentFormContainer) {
  togglePaymentButton.addEventListener("click", function () {
    paymentFormContainer.hidden = !paymentFormContainer.hidden;

    togglePaymentButton.textContent = paymentFormContainer.hidden
      ? "+ إضافة دفعة جديدة"
      : "إغلاق نموذج الإضافة";
  });
}
