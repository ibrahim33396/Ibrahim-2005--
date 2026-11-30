// إعدادات الـ Firebase الخاصة بالمشروع
const firebaseConfig = {
  apiKey: "AIzaSyDlv0ygMBeIVLQo2AzDIrHzGb_AeDDh-q0",
  authDomain: "ibrahim-f988d.firebaseapp.com",
  databaseURL: "https://ibrahim-f988d-default-rtdb.firebaseio.com",
  projectId: "ibrahim-f988d",
  storageBucket: "ibrahim-f988d.firebasestorage.app",
  messagingSenderId: "244171133502",
  appId: "1:244171133502:web:eff38819fd52402960f76f",
  measurementId: "G-XMWFJ3HGNP"
};
firebase.initializeApp(firebaseConfig);
const dbRef = firebase.database().ref('asfour_data');

let db = [];
let whs = ["المخزن الرئيسي"];
let groupsList = ["تربيع", "مجاري", "مبسط"];
let logs = [];
let reservations = [];
let users = { "admin": { pass: "000", role: "admin" } }; 
let appLogoBase64 = "";
let tempInvoice = { in: [], out: [] };

let selectedStockItem = null;
let selectedInventoryItem = null;
let selectedLogItem = null; 
let currentDropdownFocusIndex = -1;
let currentLoggedUser = "";

// === دوال مساعدة للأرقام العربية (الهندية) والبحث المرن والمجموعات ===
function toArabicNumbers(str) {
    if (str === null || str === undefined) return '';
    return String(str).replace(/[0-9]/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
}

function normalizeForSearch(str) {
    if (!str) return '';
    return String(str)
        .replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
        .toLowerCase()
        .trim();
}

function getItemGroup(item) {
    if (!item) return 'أخرى';
    if (item.group && item.group.trim() !== '') return item.group.trim();
    const firstWord = String(item.name || '').trim().split(/\s+/)[0];
    return firstWord || 'أخرى';
}

function getAllGroups() {
    const groupSet = new Set(groupsList.map(g => g.trim()).filter(Boolean));
    db.forEach(item => {
        groupSet.add(getItemGroup(item));
    });
    return Array.from(groupSet);
}

function updateGroupDropdowns() {
    const groups = getAllGroups();
    ['stockGroupFilter', 'invGroupFilter'].forEach(id => {
        const el = document.getElementById(id);
        if (el) {
            const currentVal = el.value;
            let options = '<option value="ALL">📂 كل المجموعات</option>';
            groups.forEach(g => {
                options += `<option value="${g}">📦 ${toArabicNumbers(g)}</option>`;
            });
            el.innerHTML = options;
            if (currentVal && (currentVal === 'ALL' || groups.includes(currentVal))) {
                el.value = currentVal;
            }
        }
    });

    const newProdGroupSelect = document.getElementById('newProdGroup');
    if (newProdGroupSelect) {
        const currentVal = newProdGroupSelect.value;
        let options = '<option value="">-- تحديد تلقائي من اسم المادة --</option>';
        groups.forEach(g => {
            options += `<option value="${g}">📦 ${toArabicNumbers(g)}</option>`;
        });
        newProdGroupSelect.innerHTML = options;
        if (currentVal && groups.includes(currentVal)) {
            newProdGroupSelect.value = currentVal;
        }
    }
}

function selectGroupCard(groupName) {
    const el = document.getElementById('stockGroupFilter');
    if (!el) return;
    el.value = (el.value === groupName) ? 'ALL' : groupName;
    renderData();
}

// === إدارة المجموعات (إضافة / تعديل / حذف) ===
function addNewGroup() {
    if (!isAdmin()) return alert("🚨 عذراً، إدارة المجموعات صلاحية للمدير فقط.");
    const input = document.getElementById('newGroupName');
    const rawVal = input.value.trim();
    if (!rawVal) return;

    const val = toArabicNumbers(rawVal);
    const allGroups = getAllGroups();
    if (allGroups.some(g => normalizeForSearch(g) === normalizeForSearch(val))) {
        alert("🚨 هذه المجموعة موجودة مسبقاً.");
        input.focus();
        return;
    }

    groupsList.push(val);
    input.value = '';
    save();
    updateGroupDropdowns();
    input.focus();
}

function quickAddGroup() {
    if (!isAdmin()) return alert("🚨 عذراً، إدارة المجموعات صلاحية للمدير فقط.");
    const rawVal = prompt("أدخل اسم المجموعة الجديدة:");
    if (!rawVal || !rawVal.trim()) return;

    const val = toArabicNumbers(rawVal.trim());
    const allGroups = getAllGroups();
    if (allGroups.some(g => normalizeForSearch(g) === normalizeForSearch(val))) {
        alert("🚨 هذه المجموعة موجودة مسبقاً، سيتم اختيارها لك.");
    } else {
        groupsList.push(val);
        save();
    }

    updateGroupDropdowns();
    const selectEl = document.getElementById('newProdGroup');
    if (selectEl) {
        selectEl.value = val;
        selectEl.focus();
    }
}

function editGroupName(oldName) {
    if (!isAdmin()) return alert("🚨 صلاحية محصورة بالمدير.");
    const rawNew = prompt(`تعديل اسم المجموعة [ ${toArabicNumbers(oldName)} ] إلى:`, toArabicNumbers(oldName));
    if (!rawNew || !rawNew.trim()) return;

    const newName = toArabicNumbers(rawNew.trim());
    if (newName === oldName) return;

    const idx = groupsList.indexOf(oldName);
    if (idx !== -1) {
        groupsList[idx] = newName;
    } else if (!groupsList.includes(newName)) {
        groupsList.push(newName);
    }

    db.forEach(item => {
        if (getItemGroup(item) === oldName) {
            item.group = newName;
        }
    });

    save();
    updateGroupDropdowns();
    alert("✅ تم تعديل اسم المجموعة وتحديث المواد المرتبطة بها!");
}

function removeGroup(groupName) {
    if (!isAdmin()) return alert("🚨 صلاحية محصورة بالمدير.");
    if (confirm(`هل تريد حذف المجموعة [ ${toArabicNumbers(groupName)} ] من القائمة؟`)) {
        groupsList = groupsList.filter(g => g !== groupName);
        save();
        updateGroupDropdowns();
    }
}

(function initTheme() {
    const savedTheme = localStorage.getItem('asfour-theme') || 'dark';
    document.documentElement.setAttribute('data-theme', savedTheme);
})();

function toggleTheme() {
    const currentTheme = document.documentElement.getAttribute('data-theme');
    const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', newTheme);
    localStorage.setItem('asfour-theme', newTheme);
}

function isAdmin() {
    if (!users[currentLoggedUser]) return false;
    return users[currentLoggedUser].role === 'admin' || currentLoggedUser.toLowerCase() === 'admin';
}

function isViewer() {
    if (!users[currentLoggedUser]) return false;
    return users[currentLoggedUser].role === 'viewer';
}

const loginFields = [document.getElementById('adminUser'), document.getElementById('adminPass'), document.getElementById('loginSubmitBtn')];
loginFields.forEach((field, index) => {
    if(!field) return;
    field.addEventListener('keydown', function(e) {
        if (document.getElementById('login-screen').style.display === 'none') return;

        if (e.key === 'ArrowDown' || e.key === 'Enter') {
            if (e.key === 'Enter' && (field.id === 'adminPass' || field.id === 'loginSubmitBtn')) {
                login();
                return;
            }
            e.preventDefault();
            let nextIdx = (index + 1) % loginFields.length;
            loginFields[nextIdx].focus();
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            let prevIdx = (index - 1 + loginFields.length) % loginFields.length;
            loginFields[prevIdx].focus();
        }
    });
});

window.addEventListener('DOMContentLoaded', () => {
    if(document.getElementById('adminUser')) {
        document.getElementById('adminUser').focus();
    }
});

function login() {
    const userInput = document.getElementById('adminUser').value.trim();
    const passInput = document.getElementById('adminPass').value;
    const errorMsg = document.getElementById('loginError');
    let userAccount = users[userInput];
    let isValid = false;
    
    if (userAccount) {
        if (typeof userAccount === 'object' && userAccount.pass === passInput) {
            isValid = true;
        } else if (typeof userAccount === 'string' && userAccount === passInput) {
            users[userInput] = { pass: passInput, role: userInput.toLowerCase() === 'admin' ? 'admin' : 'employee' };
            isValid = true;
        }
    }
    
    if (isValid) { 
        currentLoggedUser = userInput;
        document.getElementById('login-screen').style.display = 'none';
        document.getElementById('main-app').style.display = 'block';
        document.getElementById('currentUserLabel').innerText = `👤 المستخدِم: ${userInput}`;
        
        const setupTab = document.getElementById('setupTabBtn');
        const roleLabel = document.getElementById('roleLabel');
        
        if (isViewer()) {
            document.body.classList.add('viewer-mode');
            document.body.classList.remove('admin-mode');
            setupTab.style.display = 'none';
            roleLabel.innerHTML = `<span style="background:#3498db; color:white; padding:2px 6px; border-radius:4px; font-size:11px;">زائر (مراقبة فقط)</span>`;
        } else if (isAdmin()) {
            document.body.classList.remove('viewer-mode');
            document.body.classList.add('admin-mode');
            setupTab.style.display = 'block';
            roleLabel.innerHTML = `<span style="background:var(--danger); color:white; padding:2px 6px; border-radius:4px; font-size:11px;">مدير نظام</span>`;
        } else {
            document.body.classList.remove('viewer-mode');
            document.body.classList.remove('admin-mode');
            setupTab.style.display = 'none';
            roleLabel.innerHTML = `<span style="background:var(--orange); color:white; padding:2px 6px; border-radius:4px; font-size:11px;">موظف</span>`;
        }

        errorMsg.style.display = 'none';
        updateGroupDropdowns();
        renderData();
        
        setTimeout(() => {
            const searchEl = document.getElementById('stockSearch');
            if(searchEl) searchEl.focus();
        }, 100);
    } else {
        errorMsg.style.display = 'block';
        document.getElementById('adminPass').value = '';
        document.getElementById('adminPass').focus();
    }
}

// === دالة الترقيم التلقائي لفاتورة داخل ===
function generateAutoInvoiceIn() {
    let maxNum = 0;
    logs.forEach(log => {
        if (log.invoiceNum) {
            let numMatch = String(log.invoiceNum).match(/\d+/);
            if (numMatch) {
                let num = parseInt(numMatch[0]);
                if (num > maxNum) {
                    maxNum = num;
                }
            }
        }
    });
    let newNum = maxNum + 1;
    const inInvInput = document.getElementById('inInvoiceNum');
    if (inInvInput) {
        inInvInput.value = newNum;
    }
}

dbRef.on('value', (snapshot) => {
    const data = snapshot.val();
    if (data && (data.items || data.warehouses || data.users)) {
        db = data.items || [];
        whs = data.warehouses || ["المخزن الرئيسي"];
        groupsList = data.groups || ["تربيع", "مجاري", "مبسط"];
        logs = data.logs || [];
        reservations = data.reservations || [];
        appLogoBase64 = data.appLogoBase64 || ""; 
    
        users = data.users || { "admin": { pass: "000", role: "admin" } }; 
        
        if(!users["admin"]) {
            users["admin"] = { pass: "000", role: "admin" };
        }
        
        updateWHDropdowns();
        updateGroupDropdowns();
        displayUploadedLogo(); 
        
        if (document.getElementById('main-app').style.display === 'block') {
            renderData(); 
            if (document.getElementById('in-view').style.display === 'block') {
                generateAutoInvoiceIn();
            }
        }
    }
});

function updateWHDropdowns() {
    ['stockWHFilter', 'invWHFilter', 'filterLogWH'].forEach(id => {
        const el = document.getElementById(id);
        if(el) {
            const currentVal = el.value;
            let options = id === 'filterLogWH' ? '<option value="ALL">🔽 كل المستودعات</option>' : '<option value="ALL">🌍 كل المستودعات</option>';
            whs.forEach(w => { options += `<option value="${w}">📍 ${w}</option>`; });
            el.innerHTML = options;
            el.value = currentVal;
        }
    });
}

function save() {
    if(!users["admin"]) users["admin"] = { pass: "000", role: "admin" };
    dbRef.set({
        items: db,
        warehouses: whs,
        groups: groupsList,
        logs: logs,
        reservations: reservations,
        users: users,
        appLogoBase64: appLogoBase64
    });
}

function uploadLogoToServer() {
    if(!isAdmin()) return alert("🚨 عذراً، رفع وتحديث الشعار صلاحية تابعة للمدير فقط.");
    const file = document.getElementById('logoInput').files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onloadend = function() {
        appLogoBase64 = reader.result; 
        save();
        alert("✅ تم رفع وحفظ الشعار الرسمي الجديد في قاعدة البيانات بنجاح!");
    };
    reader.readAsDataURL(file);
}

function displayUploadedLogo() {
    const logoImg = document.getElementById('headerLogo');
    if(logoImg) {
        if(appLogoBase64) {
            logoImg.src = appLogoBase64;
            logoImg.style.display = 'block';
        } else {
            logoImg.style.display = 'none';
        }
    }
}

function setDefaultDates() {
    const today = new Date().toISOString().split('T')[0];
    if(document.getElementById('inDate')) document.getElementById('inDate').value = today;
    if(document.getElementById('outDate')) document.getElementById('outDate').value = today;
}

function checkInvoiceUniqueness(e, type, nextId) {
    if (e.key === 'Enter') {
        e.preventDefault();
        let invInput = document.getElementById(type + 'InvoiceNum');
        let invNum = invInput.value.trim();

        if (type === 'out' && invNum === "") {
            alert("🚨 يرجى إدخال رقم فاتورة الخارج أولاً! لا يمكن المتابعة بدون رقم الفاتورة.");
            invInput.focus();
            return;
        }

        if (invNum !== "") {
            let isDuplicate = logs.some(l => l.invoiceNum === invNum);
            if (isDuplicate) {
                alert("🚨 خطأ: رقم الفاتورة مستخدم وموجود مسبقاً في الأرشيف! يرجى إدخال رقم جديد.");
                invInput.value = ""; 
                invInput.focus(); 
                return;
            }
        }
        const nextEl = document.getElementById(nextId);
        if (nextEl) nextEl.focus();
    }
}

function kbNav(e, nextId) { 
    if (e.key === 'Enter') { 
        e.preventDefault();
        if (nextId === 'btn_SUBMIT_IN') { addToInvoice('in'); return; }
        if (nextId === 'btn_SUBMIT_OUT') { addToInvoice('out'); return; }
        if (nextId === 'btn_SUBMIT_RES') { addReservation(); return; }
        
        const nextEl = document.getElementById(nextId);
        if(nextEl) nextEl.focus();
    } 
}

// === اختصارات الكيبورد العامة للتنقل السريع ===
document.addEventListener('keydown', function(e) {
    if (document.getElementById('main-app').style.display !== 'block') return;

    // Alt + 1..7 للتنقل المباشر بين التبويبات
    if (e.altKey && e.key >= '1' && e.key <= '7') {
        e.preventDefault();
        const tabsButtons = Array.from(document.querySelectorAll('#mainTabsList .tab-btn'));
        const idx = parseInt(e.key) - 1;
        if (tabsButtons[idx] && tabsButtons[idx].style.display !== 'none') {
            tabsButtons[idx].click();
        }
        return;
    }

    // Ctrl + Enter لترحيل الفاتورة مباشرة
    if (e.ctrlKey && e.key === 'Enter') {
        if (document.getElementById('in-view').style.display === 'block') {
            e.preventDefault();
            saveFinalInvoice('in');
            return;
        }
        if (document.getElementById('out-view').style.display === 'block') {
            e.preventDefault();
            saveFinalInvoice('out');
            return;
        }
    }

    // Escape لإغلاق القوائم المنسدلة وإلغاء التركيز
    if (e.key === 'Escape') {
        closeAllDropdowns();
        if (document.activeElement) document.activeElement.blur();
        return;
    }

    if (document.activeElement.tagName === 'INPUT' || document.activeElement.tagName === 'SELECT') return; 

    const tabsButtons = Array.from(document.querySelectorAll('#mainTabsList .tab-btn')).filter(btn => btn.style.display !== 'none');
    let currentIndex = tabsButtons.indexOf(document.activeElement);

    if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (currentIndex === -1) {
            tabsButtons[0].focus();
        } else {
            let nextIndex = (currentIndex + 1) % tabsButtons.length;
            tabsButtons[nextIndex].focus();
            tabsButtons[nextIndex].click();
        }
    } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (currentIndex === -1) {
            tabsButtons[0].focus();
        } else {
            let prevIndex = (currentIndex - 1 + tabsButtons.length) % tabsButtons.length;
            tabsButtons[prevIndex].focus();
            tabsButtons[prevIndex].click();
        }
    }
});

function handleDropdownNavigation(e, type) {
    let dropdownId = type + 'Dropdown';
    if(type === 'resGlobal') dropdownId = 'resSearchDropdown';
    if(type === 'logGlobal') dropdownId = 'logSearchDropdown';

    const dropdown = document.getElementById(dropdownId);
    if (!dropdown || dropdown.style.display === 'none') return;
    const items = dropdown.getElementsByClassName('custom-dropdown-item');
    
    if (e.key === 'ArrowDown') {
        e.preventDefault();
        currentDropdownFocusIndex++;
        if (currentDropdownFocusIndex >= items.length) currentDropdownFocusIndex = 0;
        setActiveDropdownItem(items);
    } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        currentDropdownFocusIndex--;
        if (currentDropdownFocusIndex < 0) currentDropdownFocusIndex = items.length - 1;
        setActiveDropdownItem(items);
    } else if (e.key === 'Enter') {
        e.preventDefault();
        if (currentDropdownFocusIndex > -1 && items[currentDropdownFocusIndex]) {
            items[currentDropdownFocusIndex].click();
        } else if (items.length > 0) {
            items[0].click();
        }
    } else if (e.key === 'Escape') {
        closeAllDropdowns();
    }
}

function setActiveDropdownItem(items) {
    for (let i = 0; i < items.length; i++) { items[i].classList.remove('focused'); }
    if (items[currentDropdownFocusIndex]) {
        items[currentDropdownFocusIndex].classList.add('focused');
        items[currentDropdownFocusIndex].scrollIntoView({ block: 'nearest' });
    }
}

function switchTab(id, btn) {
    document.querySelectorAll('.tab-content').forEach(c => c.style.display = 'none');
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    document.getElementById(id).style.display = 'block';
    if(btn) btn.classList.add('active');
    selectedStockItem = null;
    selectedInventoryItem = null;
    selectedLogItem = null; 
    document.getElementById('editResIndex').value = "-1";
    if(document.getElementById('btn_SUBMIT_RES')) document.getElementById('btn_SUBMIT_RES').innerText = "🔒 تثبيت الحجز (Enter)";
    if(document.getElementById('stockSearch')) document.getElementById('stockSearch').value = '';
    if(document.getElementById('invSearch')) document.getElementById('invSearch').value = '';
    if(document.getElementById('logItemSearch')) document.getElementById('logItemSearch').value = '';

    closeAllDropdowns();
    renderData();

    if(id === 'in-view') {
        generateAutoInvoiceIn();
    }

    // تركيز تلقائي على الحقل الأساسي لكل تبويب لتسهيل العمل بالكيبورد
    setTimeout(() => {
        const focusMap = {
            'stock-view': 'stockSearch',
            'inv-view': 'invSearch',
            'in-view': 'inNameSearch',
            'out-view': 'outInvoiceNum',
            'res-view': isAdmin() ? 'resNameSearch' : 'resSearchQuery',
            'logs-view': 'printInvoiceInput',
            'setup-view': 'newProdItem'
        };
        const targetEl = document.getElementById(focusMap[id]);
        if (targetEl && targetEl.offsetParent !== null) {
            targetEl.focus();
        }
    }, 50);
}

function showDropdown(type) {
    closeAllDropdowns();
    currentDropdownFocusIndex = -1;
    const dropdown = document.getElementById(type + 'Dropdown');
    const inputVal = normalizeForSearch(document.getElementById(type + 'NameSearch').value);
    
    let filtered = db.filter(item => normalizeForSearch(item.name).includes(inputVal));
    if(filtered.length === 0) filtered = db;
    dropdown.innerHTML = filtered.map(item => `
        <div class="custom-dropdown-item" onclick="selectDropdownItem('${type}', '${item.name}')">${toArabicNumbers(item.name)}</div>
    `).join('');
    dropdown.style.display = 'block';
}

function filterDropdown(type) {
    currentDropdownFocusIndex = -1;
    const dropdown = document.getElementById(type + 'Dropdown');
    const inputVal = normalizeForSearch(document.getElementById(type + 'NameSearch').value);
    const filtered = db.filter(item => normalizeForSearch(item.name).includes(inputVal));
    if(filtered.length > 0) {
        dropdown.innerHTML = filtered.map(item => `
            <div class="custom-dropdown-item" onclick="selectDropdownItem('${type}', '${item.name}')">${toArabicNumbers(item.name)}</div>
        `).join('');
        dropdown.style.display = 'block';
    } else {
        dropdown.style.display = 'none';
    }
}

function showGlobalSearchDropdown(view) {
    closeAllDropdowns();
    currentDropdownFocusIndex = -1;
    let dropdownId = view + 'Dropdown', inputId = view + 'Search';
    
    if(view === 'res') { dropdownId = 'resSearchDropdown'; inputId = 'resSearchQuery'; }
    if(view === 'logGlobal') { dropdownId = 'logSearchDropdown'; inputId = 'logItemSearch'; }
    
    const dropdown = document.getElementById(dropdownId);
    if (!dropdown) return;
    const inputVal = normalizeForSearch(document.getElementById(inputId).value);
    let listItems = [];
    if(view === 'stock' || view === 'inv' || view === 'logGlobal') {
        listItems = db.map(i => i.name);
    } else if(view === 'res') {
        let uniqueCustomers = [...new Set(reservations.map(r => r.customer).filter(Boolean))];
        let uniqueItems = [...new Set(reservations.map(r => r.name).filter(Boolean))];
        listItems = [...uniqueCustomers, ...uniqueItems];
    }

    let filtered = listItems.filter(name => normalizeForSearch(name).includes(inputVal));
    if(filtered.length === 0) filtered = listItems.slice(0, 15);
    dropdown.innerHTML = filtered.map(name => `
        <div class="custom-dropdown-item" onclick="selectGlobalSearchItem('${view}', '${name}')">${toArabicNumbers(name)}</div>
    `).join('');
    dropdown.style.display = 'block';
}

function filterGlobalSearch(view) {
    currentDropdownFocusIndex = -1;
    let dropdownId = view + 'Dropdown', inputId = view + 'Search';
    
    if(view === 'res') { dropdownId = 'resSearchDropdown'; inputId = 'resSearchQuery'; }
    if(view === 'logGlobal') { dropdownId = 'logSearchDropdown'; inputId = 'logItemSearch'; }
    
    const dropdown = document.getElementById(dropdownId);
    if (!dropdown) return;
    const inputVal = normalizeForSearch(document.getElementById(inputId).value);
    let listItems = [];
    if(view === 'stock' || view === 'inv' || view === 'logGlobal') {
        listItems = db.map(i => i.name);
    } else if(view === 'res') {
        let uniqueCustomers = [...new Set(reservations.map(r => r.customer).filter(Boolean))];
        let uniqueItems = [...new Set(reservations.map(r => r.name).filter(Boolean))];
        listItems = [...uniqueCustomers, ...uniqueItems];
    }

    let filtered = listItems.filter(name => normalizeForSearch(name).includes(inputVal));
    if(filtered.length > 0) {
        dropdown.innerHTML = filtered.map(name => `
            <div class="custom-dropdown-item" onclick="selectGlobalSearchItem('${view}', '${name}')">${toArabicNumbers(name)}</div>
        `).join('');
        dropdown.style.display = 'block';
    } else {
        dropdown.style.display = 'none';
    }
    
    if(!inputVal) {
        if(view === 'stock') selectedStockItem = null;
        if(view === 'inv') selectedInventoryItem = null;
        if(view === 'logGlobal') selectedLogItem = null;
    }
    renderData();
}

function selectGlobalSearchItem(view, value) {
    let dropdownId = view + 'Dropdown', inputId = view + 'Search';
    if(view === 'res') { dropdownId = 'resSearchDropdown'; inputId = 'resSearchQuery'; }
    if(view === 'logGlobal') { dropdownId = 'logSearchDropdown'; inputId = 'logItemSearch'; }
    
    document.getElementById(inputId).value = toArabicNumbers(value);
    document.getElementById(dropdownId).style.display = 'none';
    currentDropdownFocusIndex = -1;
    if(view === 'stock') selectedStockItem = value;
    if(view === 'inv') selectedInventoryItem = value;
    if(view === 'logGlobal') selectedLogItem = value; 
    
    renderData();
}

function closeAllDropdowns() {
    document.querySelectorAll('.custom-dropdown-list').forEach(d => d.style.display = 'none');
    currentDropdownFocusIndex = -1;
}

document.addEventListener('click', function(e) {
    if (!e.target.closest('.searchable-select-container')) closeAllDropdowns();
});

function selectDropdownItem(type, value) {
    document.getElementById(type + 'NameSearch').value = toArabicNumbers(value);
    document.getElementById(type + 'Name').value = value;
    document.getElementById(type+'Dropdown').style.display = 'none';
    currentDropdownFocusIndex = -1;
    if(document.getElementById(type + 'Qty')) document.getElementById(type + 'Qty').focus();
}

// === إضافة مادة جديدة بالأرقام الهندية والمجموعة المختارة وإدراجها بعد المواد المشابهة لها ===
function addNewItem() {
    if(!isAdmin()) return alert("🚨 عذراً، لا تمتلك صلاحيات الإضافة أو الحذف.");
    const itemInput = document.getElementById('newProdItem');
    const groupSelect = document.getElementById('newProdGroup');
    const rawVal = itemInput.value.trim();
    if(!rawVal) {
        itemInput.focus();
        return;
    }

    const val = toArabicNumbers(rawVal);
    const selectedGroup = groupSelect ? groupSelect.value.trim() : '';
    const groupVal = selectedGroup ? toArabicNumbers(selectedGroup) : val.split(/\s+/)[0];

    if(db.find(i => normalizeForSearch(i.name) === normalizeForSearch(val))) {
        alert("🚨 هذه المادة موجودة مسبقاً في القائمة.");
        itemInput.focus();
        return;
    }

    if (!groupsList.some(g => normalizeForSearch(g) === normalizeForSearch(groupVal))) {
        groupsList.push(groupVal);
    }

    const targetGroupNorm = normalizeForSearch(groupVal);
    let lastSimilarIndex = -1;

    for (let i = db.length - 1; i >= 0; i--) {
        const itemGroupNorm = normalizeForSearch(getItemGroup(db[i]));
        if (itemGroupNorm === targetGroupNorm) {
            lastSimilarIndex = i;
            break;
        }
    }

    const newItemObj = { name: val, group: groupVal, stocks: {}, weights: {} };

    if (lastSimilarIndex !== -1) {
        db.splice(lastSimilarIndex + 1, 0, newItemObj);
    } else {
        db.push(newItemObj);
    }

    itemInput.value = '';
    save();
    itemInput.focus();
}

function editItemName(oldName) {
    if(!isAdmin()) return alert("🚨 عذراً، صلاحية التعديل محصورة بالمدير.");
    const item = db.find(i => i.name === oldName);
    if (!item) return;

    const newNameInput = prompt(`تعديل اسم المادة الحالي [ ${toArabicNumbers(oldName)} ] إلى:`, toArabicNumbers(oldName));
    if (!newNameInput || newNameInput.trim() === "") return;

    const newName = toArabicNumbers(newNameInput.trim());
    if (db.find(i => i.name !== oldName && normalizeForSearch(i.name) === normalizeForSearch(newName))) {
        return alert("🚨 هذا الاسم موجود بالفعل في قائمة المواد.");
    }

    const currentGroup = getItemGroup(item);
    const newGroupInput = prompt(`تعديل اسم المجموعة (المجموعات المتاحة: ${getAllGroups().join('، ')}):`, toArabicNumbers(currentGroup));
    if (newGroupInput !== null && newGroupInput.trim() !== "") {
        const cleanGroup = toArabicNumbers(newGroupInput.trim());
        item.group = cleanGroup;
        if (!groupsList.some(g => normalizeForSearch(g) === normalizeForSearch(cleanGroup))) {
            groupsList.push(cleanGroup);
        }
    }

    if (newName !== oldName) {
        item.name = newName;
        logs.forEach(l => { if (l.name === oldName) l.name = newName; });
        reservations.forEach(r => { if (r.name === oldName) r.name = newName; });
    }
    
    save();
    alert("✅ تم تعديل المادة والمجموعة بنجاح!");
    renderData();
}

function addNewWH() {
    if(!isAdmin()) return alert("🚨 هذا الإجراء متاح فقط لمدير النظام.");
    const input = document.getElementById('newWHName');
    const val = input.value.trim();
    if(!val || whs.includes(val)) return;
    whs.push(val);
    input.value = '';
    save();
    input.focus();
}

function addNewUser() {
    if(!isAdmin()) return alert("🚨 حماية النظام: لا يمكن للموظفين إضافة حسابات جديدة.");
    const user = document.getElementById('newUserName').value.trim();
    const pass = document.getElementById('newUserPass').value.trim();
    const role = document.getElementById('newUserRole').value;
    if(!user || !pass) return alert("الرجاء كتابة اسم مستخدم وكلمة سر صحيحة");
    if(user.toLowerCase() === 'admin' && currentLoggedUser.toLowerCase() !== 'admin') {
        return alert("لا يمكن تعديل حساب المدير الأساسي إلا من خلال الحساب نفسه.");
    }

    users[user] = { pass: pass, role: role };
    document.getElementById('newUserName').value = '';
    document.getElementById('newUserPass').value = '';
    save();
    alert(`✅ تم حفظ حساب [ ${user} ] بنجاح!`);
    document.getElementById('newUserName').focus();
}

function editUserFields(oldUser) {
    if(!isAdmin()) return alert("🚨 غير مصرح لك بتعديل بيانات الحسابات.");
    if (oldUser.toLowerCase() === 'admin') {
        return alert("🚨 لا يمكن تعديل اسم حساب admin الأساسي للنظام لدواعي الأمان.");
    }
    
    const currentAcc = users[oldUser];
    const currentPass = typeof currentAcc === 'object' ? currentAcc.pass : currentAcc;
    const currentRole = typeof currentAcc === 'object' ? (currentAcc.role || 'employee') : 'employee';
    const newUserName = prompt(`تعديل اسم الحساب الحالي [ ${oldUser} ] إلى:`, oldUser);
    if (!newUserName || newUserName.trim() === "") return;
    if (newUserName.trim() !== oldUser && users[newUserName.trim()]) {
        return alert("🚨 خطأ: اسم المستخدم الجديد مستخدم بالفعل.");
    }

    const newRoleInput = prompt(`تعديل الصلاحيات:\nاكتب (1) لجعله: مدير نظام\nاكتب (2) لجعله: موظف\nاكتب (3) لجعله: زائر (قراءة فقط)`, currentRole === 'admin' ? '1' : (currentRole === 'viewer' ? '3' : '2'));
    if (!newRoleInput) return;

    let targetRole = 'employee';
    if (newRoleInput.trim() === '1') targetRole = 'admin';
    if (newRoleInput.trim() === '3') targetRole = 'viewer';

    delete users[oldUser];
    users[newUserName.trim()] = { pass: currentPass, role: targetRole };
    save();
    alert(`✅ تم تعديل بيانات الحساب بنجاح!`);
}

function removeUser(user) {
    if(!isAdmin()) return alert("🚨 غير مصرح لك.");
    if (user.toLowerCase() === 'admin') {
        return alert("🚨 خطأ أمني: لا يمكن حذف حساب المدير الرئيسي.");
    }
    if(confirm(`هل تريد حذف حساب الموظف [ ${user} ] نهائياً؟`)) {
        delete users[user];
        save();
        alert("تم الحذف.");
    }
}

function editWHName(oldName) {
    if(!isAdmin()) return alert("🚨 صلاحية محصورة بالمدير.");
    const newName = prompt(`تعديل اسم المستودع الحالي [ ${oldName} ] إلى:`, oldName);
    if (!newName || newName.trim() === "" || newName === oldName) return;
    if (whs.includes(newName.trim())) return alert("🚨 هذا الاسم موجود بالفعل.");
    const index = whs.indexOf(oldName);
    if (index !== -1) {
        whs[index] = newName.trim();
        db.forEach(item => {
            if (item.stocks && item.stocks[oldName] !== undefined) {
                item.stocks[newName.trim()] = item.stocks[oldName];
                delete item.stocks[oldName];
            }
            if (item.weights && item.weights[oldName] !== undefined) {
                item.weights[newName.trim()] = item.weights[oldName];
                delete item.weights[oldName];
            }
        });
        logs.forEach(l => { if (l.wh === oldName) l.wh = newName.trim(); });
        reservations.forEach(r => { if (r.wh === oldName) r.wh = newName.trim(); });
        save();
        alert("✅ تم تعديل اسم المستودع بنجاح!");
    }
}

function removeWH(whName) {
    if(!isAdmin()) return alert("🚨 يتطلب صلاحيات المشرف.");
    if (confirm(`⚠️ هل أنت متأكد من حذف مستودع [ ${whName} ] نهائياً؟`)) {
        const index = whs.indexOf(whName);
        if (index !== -1) {
            whs.splice(index, 1);
            db.forEach(item => {
                if (item.stocks) delete item.stocks[whName];
                if (item.weights) delete item.weights[whName];
            });
            logs = logs.filter(l => l.wh !== whName);
            reservations = reservations.filter(r => r.wh !== whName);
            save();
            alert(`✅ تم حذف المستودع وتصفية البيانات والعمليات والأرقام المتعلقة به بالكامل.`);
        }
    }
}

function quickEditItem(itemName) {
    if(isViewer()) return alert("🚨 عذراً، حسابك للقراءة فقط.");
    if(!isAdmin()) return alert("🚨 الإجراء مرفوض للموظفين.");
    const item = db.find(i => i.name === itemName);
    if (!item) return;

    const selectedWHFilter = document.getElementById('invWHFilter') ? document.getElementById('invWHFilter').value : 'ALL';
    let targetWH = selectedWHFilter === 'ALL' ? (whs[0] || "المخزن الرئيسي") : selectedWHFilter;
    
    if (!item.stocks) item.stocks = {};
    if (!item.weights) item.weights = {};

    let currentQty = item.stocks[targetWH] || 0;
    let currentWeight = item.weights[targetWH] || 0;
    let newQtyInput = prompt(`تعديل رصيد [ ${toArabicNumbers(itemName)} ] في [ ${targetWH} ]:\nالكمية الحالية هي (${currentQty} حزمة).\nأدخل الكمية الجديدة:`, currentQty);
    if (newQtyInput === null) return; 
    
    let newWeightInput = prompt(`أدخل الوزن الإجمالي الجديد بالـ (كجم):\nالوزن الحالي هو (${currentWeight} كجم):`, currentWeight);
    if (newWeightInput === null) return; 

    let newQty = parseFloat(newQtyInput);
    let newWeight = parseFloat(newWeightInput);
    if (isNaN(newQty) || isNaN(newWeight)) return alert("🚨 خطأ في إدخال الأرقام.");

    let isDecreaseInvoice = false;
    let diffQty = 0;
    let diffWeight = 0;

    if (newQty < currentQty) {
        isDecreaseInvoice = true;
        diffQty = currentQty - newQty;
        diffWeight = currentWeight - newWeight;
    }

    item.stocks[targetWH] = newQty;
    item.weights[targetWH] = newWeight;

    const todayDate = new Date().toLocaleDateString('ar-EG').split('-').reverse().join('/');

    if (isDecreaseInvoice) {
        logs.unshift({
            date: todayDate,
            type: "خارج",
            name: itemName,
            qty: diffQty,
            wh: targetWH,
            weight: diffWeight,
            sender: `تعديل رصيد تلقائي (${currentLoggedUser})`,
            notes: `تسوية عجز (فاتورة إخراج ناتجة عن تعديل مباشر بالرصيد)`
        });
    } else {
        logs.unshift({
            date: todayDate,
            type: "تعديل رصيد",
            name: itemName,
            qty: newQty,
            wh: targetWH,
            weight: newWeight,
            sender: `المدير (${currentLoggedUser})`,
            notes: `تصحيح يدوي مباشر للمتاح للبيع`
        });
    }

    save();
    alert("✅ تم التعديل والتحديث السحابي فورياً!");
}

function addToInvoice(type) {
    if(isViewer()) return alert("🚨 عذراً، حسابك للقراءة فقط. لا يمكنك إضافة فواتير.");
    
    const invoiceNum = document.getElementById(type+'InvoiceNum').value.trim(); 

    if (type === 'out' && invoiceNum === "") {
        document.getElementById('outInvoiceNum').focus();
        return alert("🚨 لا يمكن إضافة مواد لفاتورة الخارج بدون إدخال رقم الفاتورة!");
    }
    
    if (invoiceNum !== "") {
        if (logs.some(l => l.invoiceNum === invoiceNum)) {
            document.getElementById(type+'InvoiceNum').focus();
            return alert("🚨 خطأ: رقم الفاتورة مكرر وموجود مسبقاً في الأرشيف!");
        }
    }

    const name = document.getElementById(type+'Name').value;
    const qty = parseFloat(document.getElementById(type+'Qty').value) || 0;
    const wh = document.getElementById(type+'WH').value;
    const weight = parseFloat(document.getElementById(type+'Weight').value) || 0;
    const sender = document.getElementById(type+'Sender').value.trim();
    const notes = document.getElementById(type+'Notes').value.trim();
    
    let rawDate = document.getElementById(type+'Date').value;
    if(!rawDate) rawDate = new Date().toISOString().split('T')[0];
    const formattedDate = rawDate.split('-').reverse().join('/');
    
    if(!name || qty <= 0) return alert("اختر مادة وكمية صحيحة");
    
    tempInvoice[type].push({ name, qty, wh, weight, sender, notes, invoiceNum, date: formattedDate });
    ['NameSearch', 'Name', 'Qty', 'Weight', 'Notes'].forEach(f => document.getElementById(type+f).value = '');
    renderInvoice(type);
    
    const nextSearchInput = document.getElementById(type + 'NameSearch');
    if (nextSearchInput) nextSearchInput.focus();
}

function renderInvoice(type) {
    let totalInvoiceWeight = tempInvoice[type].reduce((sum, item) => sum + item.weight, 0);
    let tableBody = tempInvoice[type].map((item, idx) => `
        <tr>
            <td>${toArabicNumbers(item.name)}</td>
            <td>${item.qty} ح</td>
            <td>${item.wh}</td>
            <td style="font-weight:bold; color:var(--asfour-yellow);">${item.weight.toFixed(2)} كجم</td>
            <td onclick="${isViewer() ? '' : `editInvoiceItem('${type}', ${idx})`}" style="cursor:${isViewer() ? 'default' : 'pointer'}; color:${isViewer() ? 'gray' : 'var(--orange)'}; font-weight:bold;">${isViewer() ? '-' : '📝 تعديل البند'}</td>
        </tr>
    `).join('');
    if(tempInvoice[type].length > 0) {
        tableBody += `
            <tr style="background: var(--input-bg); font-weight: bold; color: var(--asfour-yellow);">
                <td colspan="3" style="text-align: left;">⚖️ الإجمالي العام:</td>
                <td colspan="2" style="color: lightgreen;">${totalInvoiceWeight.toFixed(2)} كجم</td>
            </tr>`;
    }
    document.querySelector(`#${type}InvoiceTable tbody`).innerHTML = tableBody;
}

function editInvoiceItem(type, idx) {
    if(isViewer()) return;
    const item = tempInvoice[type][idx];
    document.getElementById(type+'NameSearch').value = toArabicNumbers(item.name);
    document.getElementById(type+'Name').value = item.name;
    document.getElementById(type+'Qty').value = item.qty;
    document.getElementById(type+'WH').value = item.wh;
    document.getElementById(type+'Weight').value = item.weight;
    document.getElementById(type+'Sender').value = item.sender;
    document.getElementById(type+'Notes').value = item.notes;
    document.getElementById(type+'InvoiceNum').value = item.invoiceNum || ''; 
    
    if(item.date) {
        const parts = item.date.split('/');
        document.getElementById(type+'Date').value = `${parts[2]}-${parts[1]}-${parts[0]}`;
    }
    tempInvoice[type].splice(idx, 1); 
    renderInvoice(type);
    document.getElementById(type+'Qty').focus(); 
}

function saveFinalInvoice(type) {
    if(isViewer()) return alert("🚨 عذراً، حسابك للقراءة فقط. لا يمكنك الترحيل.");
    if(tempInvoice[type].length === 0) return;

    if (type === 'out') {
        const currentOutInvNum = document.getElementById('outInvoiceNum').value.trim();
        const finalInvNum = currentOutInvNum || (tempInvoice['out'][0] && tempInvoice['out'][0].invoiceNum ? tempInvoice['out'][0].invoiceNum.trim() : '');
        if (!finalInvNum) {
            document.getElementById('outInvoiceNum').focus();
            return alert("🚨 لا يمكن حفظ وترحيل فاتورة الخارج بدون رقم فاتورة!");
        }
        if (logs.some(l => l.invoiceNum === finalInvNum)) {
            document.getElementById('outInvoiceNum').focus();
            return alert("🚨 خطأ: رقم الفاتورة مستخدم مسبقاً في الأرشيف!");
        }
        tempInvoice['out'].forEach(item => {
            if (!item.invoiceNum || item.invoiceNum.trim() === '') {
                item.invoiceNum = finalInvNum;
            }
        });
    }

    let hasError = false;

    if (type === 'out') {
        tempInvoice[type].forEach(invItem => {
            const item = db.find(i => i.name === invItem.name);
            let currentStock = item && item.stocks && item.stocks[invItem.wh] ? item.stocks[invItem.wh] : 0;
            if (currentStock < invItem.qty) {
                alert(`🚨 خطأ في الترحيل!\n[ ${toArabicNumbers(invItem.name)} ] الرصيد الحالي بالمخزن هو (${currentStock}) فقط.`);
                hasError = true;
            }
        });
    }
    if (hasError) return;

    tempInvoice[type].forEach(invItem => {
        const item = db.find(i => i.name === invItem.name);
        if(!item.stocks) item.stocks = {};
        if(!item.weights) item.weights = {};
        if(!item.stocks[invItem.wh]) item.stocks[invItem.wh] = 0;
        if(!item.weights[invItem.wh]) item.weights[invItem.wh] = 0;
        
        if(type === 'in') {
            item.stocks[invItem.wh] += invItem.qty;
            item.weights[invItem.wh] += invItem.weight;
        } else {
            item.stocks[invItem.wh] -= invItem.qty;
            item.weights[invItem.wh] -= invItem.weight;
        }
        logs.unshift({ ...invItem, type: type === 'in' ? 'داخل' : 'خارج' });
    });
    tempInvoice[type] = [];
    renderInvoice(type);
    save();
    setDefaultDates();

    if(type === 'out') {
        document.getElementById('outInvoiceNum').value = ''; 
        document.getElementById('outInvoiceNum').focus();
    } else {
        generateAutoInvoiceIn();
        document.getElementById('inNameSearch').focus();
    }
    
    alert("تم ترحيل الفاتورة بنجاح!");
}

// === إدارة الحجوزات (صلاحية محصورة بالمدير فقط) ===
function addReservation() {
    if(!isAdmin()) return alert("🚨 عذراً، إضافة وتعديل الحجوزات صلاحية متاحة للمدير فقط.");
    const name = document.getElementById('resName').value;
    const qty = parseFloat(document.getElementById('resQty').value) || 0;
    const wh = document.getElementById('resWH').value; 
    const customer = document.getElementById('resCustomer').value.trim();
    const notes = document.getElementById('resNotes').value.trim();
    const editIndex = parseInt(document.getElementById('editResIndex').value);
    const item = db.find(i => i.name === name);
    if(!item || qty <= 0) return alert("اختر مادة صحيحة");
    
    let targetWH = wh || whs[0] || "المخزن الرئيسي";
    if (!item.stocks) item.stocks = {};

    if(editIndex > -1) {
        const oldRes = reservations[editIndex];
        const oldItem = db.find(i => i.name === oldRes.name);
        if(oldItem && oldItem.stocks) {
            let oldWH = oldRes.wh || whs[0] || "المخزن الرئيسي";
            oldItem.stocks[oldWH] = (oldItem.stocks[oldWH] || 0) + oldRes.qty;
        }
        
        let currentStock = item.stocks[targetWH] || 0;
        if (currentStock < qty) {
            if(oldItem && oldItem.stocks) {
                let oldWH = oldRes.wh || whs[0] || "المخزن الرئيسي";
                oldItem.stocks[oldWH] -= oldRes.qty;
            }
            return alert(`🚨 عذراً! الرصيد لا يكفي.`);
        }

        item.stocks[targetWH] -= qty;
        reservations[editIndex] = { name, qty, customer, notes, wh: targetWH, date: oldRes.date };
        document.getElementById('editResIndex').value = "-1";
        document.getElementById('btn_SUBMIT_RES').innerText = "🔒 تثبيت الحجز (Enter)";
    } else {
        let currentStock = item.stocks[targetWH] || 0;
        if (currentStock < qty) return alert(`🚨 عذراً! الرصيد لا يكفي للحجز في هذا المستودع.`);
        
        item.stocks[targetWH] -= qty;
        const todayDate = new Date().toLocaleDateString('ar-EG');
        reservations.push({ name, qty, customer, notes, wh: targetWH, date: todayDate });
    }

    ['resNameSearch', 'resName', 'resQty', 'resCustomer', 'resNotes'].forEach(id => document.getElementById(id).value = '');
    save();
    alert("✅ تم الحفظ بنجاح!");
    document.getElementById('resNameSearch').focus();
}

function editReservation(idx) {
    if(!isAdmin()) return alert("🚨 ميزة التعديل هي صلاحية للمدير فقط.");
    const resQuery = normalizeForSearch(document.getElementById('resSearchQuery').value);
    let filteredRes = reservations;
    if(resQuery) {
        filteredRes = reservations.filter(r => 
            (r.customer && normalizeForSearch(r.customer).includes(resQuery)) || 
            (r.name && normalizeForSearch(r.name).includes(resQuery))
        );
    }
    const targetRes = filteredRes[idx];
    const actualIndex = reservations.indexOf(targetRes);
    if (actualIndex !== -1) {
        const res = reservations[actualIndex];
        document.getElementById('resNameSearch').value = toArabicNumbers(res.name);
        document.getElementById('resName').value = res.name;
        document.getElementById('resQty').value = res.qty;
        document.getElementById('resWH').value = res.wh || whs[0] || "المخزن الرئيسي";
        document.getElementById('resCustomer').value = res.customer || '';
        document.getElementById('resNotes').value = res.notes || '';
        document.getElementById('editResIndex').value = actualIndex;
        document.getElementById('btn_SUBMIT_RES').innerText = "📝 حفظ التعديل (Enter)";
    }
}

function removeReservation(idx) {
    if(!isAdmin()) return alert("🚨 إلغاء ورفع الحجز متاح للمدير فقط.");
    if(confirm('هل تريد إلغاء الحجز وإعادة المواد للمستودع؟')) {
        const resQuery = normalizeForSearch(document.getElementById('resSearchQuery').value);
        let filteredRes = reservations;
        if(resQuery) {
            filteredRes = reservations.filter(r => 
                (r.customer && normalizeForSearch(r.customer).includes(resQuery)) || 
                (r.name && normalizeForSearch(r.name).includes(resQuery))
            );
        }
        const actualResItem = filteredRes[idx];
        const actualIndexInMain = reservations.indexOf(actualResItem);
        if(actualIndexInMain !== -1) {
            const res = reservations[actualIndexInMain];
            const item = db.find(i => i.name === res.name);
            if(item && item.stocks) {
                let targetWH = res.wh || whs[0] || "المخزن الرئيسي";
                if(!item.stocks[targetWH]) item.stocks[targetWH] = 0;
                item.stocks[targetWH] += res.qty;
            }
            reservations.splice(actualIndexInMain, 1);
            save();
        }
    }
}

function deleteLogItem(idx) {
    if(isViewer()) return;
    if(!isAdmin()) return alert("🚨 هذه الصلاحية تابعة للمدير فقط.");
    if(confirm("هل أنت متأكد من مسح هذه الحركة نهائياً؟")) {
        const typeF = document.getElementById('filterLogType').value;
        const whF = document.getElementById('filterLogWH').value;
        const senderF = normalizeForSearch(document.getElementById('filterLogSender').value);

        let filteredLogs = logs.filter(l => {
            if(typeF !== 'ALL' && l.type !== typeF) return false;
            if(whF !== 'ALL' && l.wh !== whF) return false;
            if(selectedLogItem && l.name !== selectedLogItem) return false; 
            if(senderF && !normalizeForSearch(l.sender).includes(senderF)) return false;
            return true;
        });

        const actualItem = filteredLogs[idx];
        const actualIndexInMainLogs = logs.indexOf(actualItem);
        if(actualIndexInMainLogs !== -1) {
            logs.splice(actualIndexInMainLogs, 1); 
            save();
            alert("تم مسح الحركة سحابياً.");
        }
    }
}

function renderData() {
    if((document.getElementById('inDate') && !document.getElementById('inDate').value) || (document.getElementById('outDate') && !document.getElementById('outDate').value)) {
        setDefaultDates();
    }
    const whOptions = whs.map(w => `<option value="${w}">${w}</option>`).join('');
    if(document.getElementById('inWH')) document.getElementById('inWH').innerHTML = whOptions;
    if(document.getElementById('outWH')) document.getElementById('outWH').innerHTML = whOptions;
    if(document.getElementById('resWH')) document.getElementById('resWH').innerHTML = whOptions;

    if(document.getElementById('manageBody')) {
        document.getElementById('manageBody').innerHTML = db.map((i, idx) => `
            <tr>
                <td style="font-weight:bold;">${toArabicNumbers(i.name)}</td>
                <td style="color:var(--asfour-accent); font-size:12px;">📦 ${toArabicNumbers(getItemGroup(i))}</td>
                <td><span onclick="editItemName('${i.name}')" style="cursor:pointer; color:var(--orange); font-weight:bold;">📝 تعديل</span></td>
                <td><span onclick="if(isAdmin()){ if(confirm('حذف الصنف نهائياً؟')){db.splice(${idx},1);save();} } else { alert('🚨 للمدير فقط'); }" style="cursor:pointer; color:var(--danger); font-weight:bold;">🗑️ حذف</span></td>
            </tr>
        `).join('');
    }

    if(document.getElementById('manageGroupsBody')) {
        const allGroups = getAllGroups();
        document.getElementById('manageGroupsBody').innerHTML = allGroups.map((g) => `
            <tr>
                <td style="font-weight:bold; color:var(--asfour-accent);">📦 ${toArabicNumbers(g)}</td>
                <td>
                    <span onclick="editGroupName('${g}')" style="cursor:pointer; color:var(--orange); font-weight:bold; margin-left:15px;">📝 تعديل</span>
                    <span onclick="removeGroup('${g}')" style="cursor:pointer; color:var(--danger); font-weight:bold;">🗑️ حذف</span>
                </td>
            </tr>
        `).join('');
    }

    if(document.getElementById('manageWHBody')) {
        document.getElementById('manageWHBody').innerHTML = whs.map((w) => `
            <tr>
                <td style="font-weight:bold; color:var(--asfour-yellow);">📍 ${w}</td>
                <td>
                    <span onclick="editWHName('${w}')" style="cursor:pointer; color:var(--orange); font-weight:bold; margin-left:15px;">📝 تعديل الاسم</span>
                    <span onclick="removeWH('${w}')" style="cursor:pointer; color:var(--danger); font-weight:bold;">🗑️ حذف</span>
                </td>
            </tr>
        `).join('');
    }

    if(document.getElementById('manageUsersBody')) {
        document.getElementById('manageUsersBody').innerHTML = Object.keys(users).map((user) => {
            const acc = users[user];
            const role = typeof acc === 'object' ? (acc.role || 'employee') : 'employee';
            let roleStr = '👤 موظف مخزن';
            if(role === 'admin') roleStr = '🛡️ مدير نظام';
            if(role === 'viewer') roleStr = '👀 زائر';
            
            return `
            <tr>
                <td style="font-weight:bold; color:var(--success);">${user}</td>
                <td style="color:var(--asfour-accent); font-weight:bold;">${roleStr}</td>
                <td><span onclick="editUserFields('${user}')" style="cursor:pointer; color:var(--orange); font-weight:bold;">📝 تعديل البيانات</span></td>
                <td><span onclick="removeUser('${user}')" style="cursor:pointer; color:var(--danger); font-weight:bold;">🗑️ حذف الحساب</span></td>
            </tr>`;
        }).join('');
    }

    const stockSearchQuery = document.getElementById('stockSearch') ? normalizeForSearch(document.getElementById('stockSearch').value) : '';
    const selectedWHFilter = document.getElementById('stockWHFilter') ? document.getElementById('stockWHFilter').value : 'ALL';
    const selectedGroupFilter = document.getElementById('stockGroupFilter') ? document.getElementById('stockGroupFilter').value : 'ALL';

    const groupsSummaryEl = document.getElementById('stockGroupsSummary');
    if (groupsSummaryEl) {
        const groupTotals = {};
        db.forEach(i => {
            const grp = getItemGroup(i);
            if (!groupTotals[grp]) groupTotals[grp] = { qty: 0, weight: 0 };
            const qty = selectedWHFilter === 'ALL'
                ? Object.values(i.stocks || {}).reduce((a, b) => a + b, 0)
                : (i.stocks && i.stocks[selectedWHFilter] ? i.stocks[selectedWHFilter] : 0);
            const wt = selectedWHFilter === 'ALL'
                ? Object.values(i.weights || {}).reduce((a, b) => a + b, 0)
                : (i.weights && i.weights[selectedWHFilter] ? i.weights[selectedWHFilter] : 0);
            groupTotals[grp].qty += qty;
            groupTotals[grp].weight += wt;
        });

        groupsSummaryEl.innerHTML = Object.entries(groupTotals).map(([grp, vals]) => `
            <div class="group-card ${selectedGroupFilter === grp ? 'active-group' : ''}" onclick="selectGroupCard('${grp}')">
                <h4>📦 ${toArabicNumbers(grp)}</h4>
                <div class="group-weight">⚖️ ${vals.weight.toFixed(1)} كجم</div>
                <div class="group-qty">🔢 ${vals.qty} حزمة</div>
            </div>
        `).join('');
    }

    let filteredStockDb = db.filter(i => {
        const matchesSearch = !selectedStockItem ? normalizeForSearch(i.name).includes(stockSearchQuery) : i.name === selectedStockItem;
        const matchesGroup = selectedGroupFilter === 'ALL' || getItemGroup(i) === selectedGroupFilter;
        return matchesSearch && matchesGroup;
    });
    
    if(document.getElementById('stockBody')) {
        document.getElementById('stockBody').innerHTML = filteredStockDb.map(i => {
            let totalPieces = 0, itemTotalWeight = 0, piecesDetail = '', weightsDetail = '';
            
            let totalIn = logs.filter(l => l.name === i.name && l.type === 'داخل' && (selectedWHFilter === 'ALL' || l.wh === selectedWHFilter)).reduce((sum, curr) => sum + curr.qty, 0);
            let totalOut = logs.filter(l => l.name === i.name && l.type === 'خارج' && (selectedWHFilter === 'ALL' || l.wh === selectedWHFilter)).reduce((sum, curr) => sum + curr.qty, 0);

            if(selectedWHFilter === 'ALL') {
                totalPieces = Object.values(i.stocks || {}).reduce((a, b) => a + b, 0);
                itemTotalWeight = Object.values(i.weights || {}).reduce((a, b) => a + b, 0);
                piecesDetail = Object.entries(i.stocks || {}).map(([n, v]) => v !== 0 ? `<div>📍 ${n}: <b>${v} ح</b></div>` : '').join('');
                weightsDetail = Object.entries(i.weights || {}).map(([n, w]) => w !== 0 ? `<div style="color:var(--asfour-yellow);">⚖️ ${n}: <b>${w.toFixed(1)} كج</b></div>` : '').join('');
            } else {
                totalPieces = i.stocks && i.stocks[selectedWHFilter] ? i.stocks[selectedWHFilter] : 0;
                itemTotalWeight = i.weights && i.weights[selectedWHFilter] ? i.weights[selectedWHFilter] : 0;
                if(totalPieces !== 0) piecesDetail = `<div>📍 ${selectedWHFilter}: <b>${totalPieces} ح</b></div>`;
                if(itemTotalWeight !== 0) weightsDetail = `<div style="color:var(--asfour-yellow);">⚖️ ${selectedWHFilter}: <b>${itemTotalWeight.toFixed(1)} كج</b></div>`;
            }
            return `<tr>
                <td style="font-weight:bold; color:#3498db;">${toArabicNumbers(i.name)}</td>
                <td style="color:var(--asfour-accent); font-weight:bold;">📦 ${toArabicNumbers(getItemGroup(i))}</td>
                <td style="color: lightgreen;">📥 ${totalIn} ح</td>
                <td style="color: coral;">📤 ${totalOut} ح</td>
                <td>${piecesDetail || '-'}</td>
                <td>${weightsDetail || '-'}</td>
                <td><b>${totalPieces} ح</b><br><small style="color:var(--asfour-yellow);">${itemTotalWeight.toFixed(1)} كج</small></td>
            </tr>`;
        }).join('');
    }

    const resQuery = document.getElementById('resSearchQuery') ? normalizeForSearch(document.getElementById('resSearchQuery').value) : '';
    let filteredRes = reservations.filter(r => !resQuery || (r.customer && normalizeForSearch(r.customer).includes(resQuery)) || (r.name && normalizeForSearch(r.name).includes(resQuery)));
    if(document.getElementById('resBody')) {
        document.getElementById('resBody').innerHTML = filteredRes.map((r, idx) => `
            <tr>
                <td><span style="font-weight:bold; color:var(--asfour-yellow);">${r.customer || 'بدون اسم'}</span><br><small style="color:var(--text-muted); font-size:10px;">📅 ${r.date || ''}</small></td>
                <td><span style="font-weight:600;">${toArabicNumbers(r.name)}</span><br><small style="color:var(--text-muted); font-size:11px;">📍 ${r.wh || 'المخزن الرئيسي'}</small>${r.notes ? `<br><small style="color:var(--orange); font-size:11px;">📝 ${r.notes}</small>` : ''}</td>
                <td style="font-weight:bold; text-align:center; color:lightgreen;">${r.qty} ح</td>
                <td>
                    ${!isAdmin() ? '-' : `
                    <span onclick="editReservation(${idx})" style="cursor:pointer; color:var(--asfour-yellow); font-weight:bold; margin-left:12px;">📝 تعديل</span>
                    <span onclick="removeReservation(${idx})" style="cursor:pointer; color:var(--danger); font-weight:bold;">🗑️ إلغاء</span>
                    `}
                </td>
            </tr>
        `).join('');
    }
    
    const typeFilterValue = document.getElementById('filterLogType') ? document.getElementById('filterLogType').value : 'ALL';
    const whFilterValue = document.getElementById('filterLogWH') ? document.getElementById('filterLogWH').value : 'ALL';
    const senderFilterValue = document.getElementById('filterLogSender') ? normalizeForSearch(document.getElementById('filterLogSender').value) : '';
    let filteredLogs = logs.filter(l => {
        if (typeFilterValue !== 'ALL' && l.type !== typeFilterValue) return false;
        if (whFilterValue !== 'ALL' && l.wh !== whFilterValue) return false;
        if (selectedLogItem && l.name !== selectedLogItem) return false; 
        if (senderFilterValue && !normalizeForSearch(l.sender).includes(senderFilterValue)) return false;
        return true;
    });
    
    if(document.getElementById('logsBody')) {
        document.getElementById('logsBody').innerHTML = filteredLogs.map((l, idx) => `
            <tr>
                <td>${l.date}</td>
                <td style="font-weight:bold; color:var(--asfour-accent);">${l.invoiceNum || '-'}</td>
                <td style="color:${l.type==='داخل'?'lightgreen':(l.type==='خارج'?'coral':'#3498db')}">${l.type}</td>
                <td>${toArabicNumbers(l.name)}</td>
                <td>${l.qty}</td>
                <td>${l.wh}</td>
                <td>${l.weight.toFixed(1)}</td>
                <td style="font-weight:bold; color:var(--asfour-yellow);">${l.sender || '-'}</td>
                <td>${isViewer() ? '-' : `<span onclick="deleteLogItem(${idx})" style="cursor:pointer; color:var(--danger); font-weight:bold;">🗑️ مسح</span>`}</td>
            </tr>
        `).join('');
    }
    renderInventory();
}

function renderInventory() {
    const q = document.getElementById('invSearch') ? normalizeForSearch(document.getElementById('invSearch').value) : '';
    const selectedWHFilter = document.getElementById('invWHFilter') ? document.getElementById('invWHFilter').value : 'ALL';
    const selectedGroupFilter = document.getElementById('invGroupFilter') ? document.getElementById('invGroupFilter').value : 'ALL';

    let filteredInvDb = db.filter(i => {
        const matchesSearch = !selectedInventoryItem ? normalizeForSearch(i.name).includes(q) : i.name === selectedInventoryItem;
        const matchesGroup = selectedGroupFilter === 'ALL' || getItemGroup(i) === selectedGroupFilter;
        return matchesSearch && matchesGroup;
    });

    let currentFilteredQty = 0, currentFilteredRes = 0, currentFilteredWeight = 0, currentFilteredNet = 0;
    if(document.getElementById('invBody')) {
        document.getElementById('invBody').innerHTML = filteredInvDb.map(i => {
            let totalQty = selectedWHFilter === 'ALL' ? Object.values(i.stocks || {}).reduce((a, b) => a + b, 0) : (i.stocks && i.stocks[selectedWHFilter] ? i.stocks[selectedWHFilter] : 0);
            let itemWeight = selectedWHFilter === 'ALL' ? Object.values(i.weights || {}).reduce((a, b) => a + b, 0) : (i.weights && i.weights[selectedWHFilter] ? i.weights[selectedWHFilter] : 0);

            let itemRes = reservations.filter(r => r.name === i.name && (selectedWHFilter === 'ALL' || r.wh === selectedWHFilter)).reduce((sum, curr) => sum + curr.qty, 0);
            let totalInFromLogs = logs.filter(l => l.name === i.name && l.type === 'داخل' && (selectedWHFilter === 'ALL' || l.wh === selectedWHFilter)).reduce((sum, curr) => sum + curr.qty, 0);
            let totalOutFromLogs = logs.filter(l => l.name === i.name && l.type === 'خارج' && (selectedWHFilter === 'ALL' || l.wh === selectedWHFilter)).reduce((sum, curr) => sum + curr.qty, 0);
            currentFilteredQty += (totalQty + itemRes); 
            currentFilteredRes += itemRes; 
            currentFilteredWeight += itemWeight;
            currentFilteredNet += totalQty;
            return `
                <tr>
                    <td style="font-weight:bold; color:#3498db;">${toArabicNumbers(i.name)}</td>
                    <td style="color:var(--asfour-accent); font-weight:bold;">📦 ${toArabicNumbers(getItemGroup(i))}</td>
                    <td style="color: lightgreen;">📥 ${totalInFromLogs} ح</td>
                    <td style="color: coral;">📤 ${totalOutFromLogs} ح</td>
                    <td>${totalQty + itemRes} ح</td>
                    <td style="font-weight:bold; color:lightgreen">${totalQty} ح</td>
                    <td>${isViewer() ? '-' : `<span onclick="quickEditItem('${i.name}')" style="cursor:pointer; color:var(--orange); font-weight:bold;">📝 تصحيح رصيد مباشر</span>`}</td>
                </tr>`;
        }).join('');
    }
    
    if(document.getElementById('grandTotalQty')) document.getElementById('grandTotalQty').innerText = currentFilteredQty + " حزمة";
    if(document.getElementById('grandTotalRes')) document.getElementById('grandTotalRes').innerText = currentFilteredRes + " حزمة";
    if(document.getElementById('grandTotalNet')) document.getElementById('grandTotalNet').innerText = currentFilteredNet + " حزمة";
    if(document.getElementById('grandTotalWeight')) document.getElementById('grandTotalWeight').innerText = currentFilteredWeight.toFixed(1) + " كجم";
}

function printInvoice() {
    const invNum = document.getElementById('printInvoiceInput').value.trim();
    if (!invNum) return alert("الرجاء إدخال رقم الفاتورة أولاً للطباعة.");

    const invoiceItems = logs.filter(l => l.invoiceNum === invNum);
    if (invoiceItems.length === 0) return alert("⚠️ لم يتم العثور على أي فاتورة بهذا الرقم في الأرشيف.");

    const type = invoiceItems[0].type;
    const date = invoiceItems[0].date;
    const sender = invoiceItems[0].sender;
    let totalWeight = invoiceItems.reduce((sum, item) => sum + item.weight, 0);
    let totalQty = invoiceItems.reduce((sum, item) => sum + Number(item.qty), 0);

    let printContent = `
        <html lang="ar" dir="rtl">
        <head>
            <title>طباعة فاتورة رقم - ${invNum}</title>
            <style>
                body { font-family: 'Segoe UI', Tahoma, Arial, sans-serif; padding: 20px; color: #000; background: #fff;}
                .header { text-align: center; border-bottom: 2px solid #333; padding-bottom: 10px; margin-bottom: 20px; }
                .header h1 { margin: 0; color: #2c3e50; }
                .info { display: flex; justify-content: space-between; margin-bottom: 20px; font-weight: bold; font-size: 16px;}
                table { width: 100%; border-collapse: collapse; margin-bottom: 20px; }
                th, td { border: 1px solid #333; padding: 10px; text-align: center; font-size: 14px;}
                th { background-color: #f2f2f2; color: #333; }
                .totals { margin-top: 20px; padding: 15px; border: 1px solid #333; background-color: #f9f9f9; display: inline-block; width: 100%; box-sizing: border-box;}
                .totals div { font-weight: bold; font-size: 16px; margin-bottom: 8px;}
                @media print {
                    button { display: none; }
                }
            </style>
        </head>
        <body>
            <div class="header">
                <h1>عصفور ستيل</h1>
                <h2>فاتورة ${type}</h2>
            </div>
            <div class="info">
                <div>رقم الفاتورة: <span style="color: #c0392b;">${invNum}</span></div>
                <div>التاريخ: ${date}</div>
                <div>الجهة / الزبون: ${sender || '-'}</div>
            </div>
            <table>
                <thead>
                    <tr>
                        <th>المادة</th>
                        <th>المستودع</th>
                        <th>العدد (حزم)</th>
                        <th>الوزن (كجم)</th>
                        <th>ملاحظات</th>
                    </tr>
                </thead>
                <tbody>
                    ${invoiceItems.map(item => `
                        <tr>
                            <td>${toArabicNumbers(item.name)}</td>
                            <td>${item.wh}</td>
                            <td>${item.qty}</td>
                            <td>${item.weight.toFixed(2)}</td>
                            <td>${item.notes || '-'}</td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>
            <div class="totals">
                <div>إجمالي عدد الحزم: ${totalQty} حزمة</div>
                <div>الوزن الكلي الإجمالي: ${totalWeight.toFixed(2)} كجم</div>
            </div>
            <div style="text-align: center; margin-top: 30px;">
                <button onclick="window.print()" style="padding: 10px 20px; font-size: 16px; cursor: pointer; background: #e67e22; border: none; color: #fff; font-weight: bold; border-radius: 5px;">🖨️ طباعة الآن</button>
            </div>
        </body>
        </html>
    `;

    showPreviewOverlay(printContent);
}

function exportToBeautifulExcel(title, headers, data, filename) {
    if(typeof XLSX === 'undefined') {
        alert("⚠️ مكتبة التصدير غير محملة. يرجى التحقق من اتصال الإنترنت.");
        return;
    }

    const titleStyle = {
        font: { bold: true, color: { rgb: "F1C40F" }, sz: 16 },
        fill: { fgColor: { rgb: "1E2229" } },
        alignment: { horizontal: "center", vertical: "center" }
    };

    const headerStyle = {
        font: { bold: true, color: { rgb: "FFFFFF" }, sz: 12 },
        fill: { fgColor: { rgb: "E67E22" } },
        alignment: { horizontal: "center", vertical: "center" },
        border: { 
            top: { style: "thin", color: { rgb: "555555" } }, 
            bottom: { style: "thin", color: { rgb: "555555" } }, 
            left: { style: "thin", color: { rgb: "555555" } }, 
            right: { style: "thin", color: { rgb: "555555" } } 
        }
    };

    const cellStyle = {
        font: { sz: 11, color: { rgb: "000000" } },
        alignment: { horizontal: "center", vertical: "center" },
        border: { 
            top: { style: "thin", color: { rgb: "CCCCCC" } }, 
            bottom: { style: "thin", color: { rgb: "CCCCCC" } }, 
            left: { style: "thin", color: { rgb: "CCCCCC" } }, 
            right: { style: "thin", color: { rgb: "CCCCCC" } } 
        }
    };

    const titleRow = [{ v: title, t: "s", s: titleStyle }];
    for(let i = 1; i < headers.length; i++) {
        titleRow.push({ v: "", s: titleStyle }); 
    }

    const headerRow = headers.map(h => ({ v: h, t: "s", s: headerStyle }));

    const dataRows = data.map(row => {
        return row.map(cell => {
            let isNum = typeof cell === 'number';
            return { v: cell, t: isNum ? "n" : "s", s: cellStyle };
        });
    });

    const allRows = [titleRow, headerRow, ...dataRows];
    const ws = XLSX.utils.aoa_to_sheet(allRows);

    ws["!merges"] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: headers.length - 1 } }];
    ws["!cols"] = headers.map(() => ({ wch: 22 })); 
    ws["!views"] = [{ rightToLeft: true }]; 

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "التقرير");

    const today = new Date().toLocaleDateString('ar-EG').replace(/\//g, '-');
    XLSX.writeFile(wb, `${filename}_${today}.xlsx`);
}

// ===== عرض المعاينة والفواتير داخل الصفحة مع زر "رجوع للموقع" =====
// (بدل فتح نافذة جديدة لا يمكن الرجوع منها داخل التطبيق على الجوال)
function closePreviewOverlay(silent) {
    const ov = document.getElementById('previewOverlay');
    if (!ov) return;
    ov.remove();
    document.body.style.overflow = '';
    if (!silent && history.state && history.state.asfourPreview) history.back();
}

function showPreviewOverlay(htmlContent) {
    closePreviewOverlay(true);

    const mobileFix = '<style>@media (max-width:700px){body{padding:8px!important}th,td{font-size:11px!important;padding:4px!important}.header h1{font-size:18px!important}}</style>';
    const content = htmlContent.indexOf('</head>') !== -1
        ? htmlContent.replace('</head>', mobileFix + '</head>')
        : mobileFix + htmlContent;

    const overlay = document.createElement('div');
    overlay.id = 'previewOverlay';
    overlay.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;z-index:99999;background:#fff;display:flex;flex-direction:column;direction:rtl;';

    const bar = document.createElement('div');
    bar.style.cssText = 'display:flex;gap:10px;align-items:center;justify-content:space-between;background:#1e2229;padding:10px;padding-top:calc(10px + env(safe-area-inset-top, 0px));border-bottom:3px solid #e67e22;';

    const btnStyle = 'padding:12px 16px;font-size:16px;font-weight:bold;border:none;border-radius:8px;cursor:pointer;color:#fff;font-family:inherit;';

    const backBtn = document.createElement('button');
    backBtn.type = 'button';
    backBtn.textContent = '↩ رجوع للموقع';
    backBtn.style.cssText = btnStyle + 'background:#e67e22;flex:1;';
    backBtn.onclick = function () { closePreviewOverlay(); };

    const frame = document.createElement('iframe');
    frame.style.cssText = 'flex:1;width:100%;border:0;background:#fff;';

    const printBtn = document.createElement('button');
    printBtn.type = 'button';
    printBtn.textContent = '🖨️ طباعة';
    printBtn.style.cssText = btnStyle + 'background:#2c3e50;';
    printBtn.onclick = function () {
        try { frame.contentWindow.focus(); frame.contentWindow.print(); }
        catch (e) { window.print(); }
    };

    bar.appendChild(backBtn);
    bar.appendChild(printBtn);
    overlay.appendChild(bar);
    overlay.appendChild(frame);
    document.body.appendChild(overlay);
    document.body.style.overflow = 'hidden';
    frame.srcdoc = content;

    // حتى يعمل زر/إيماءة الرجوع في الهاتف لإغلاق المعاينة
    try { history.pushState({ asfourPreview: true }, ''); } catch (e) {}
}

window.addEventListener('popstate', function () {
    if (document.getElementById('previewOverlay')) closePreviewOverlay(true);
});
window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && document.getElementById('previewOverlay')) closePreviewOverlay();
});

function previewData(title, headers, data) {
    let printContent = `
        <html lang="ar" dir="rtl">
        <head>
            <title>${title}</title>
            <style>
                body { font-family: 'Segoe UI', Tahoma, Arial, sans-serif; padding: 20px; color: #000; background: #fff;}
                .header { text-align: center; border-bottom: 2px solid #333; padding-bottom: 10px; margin-bottom: 20px; }
                .header h1 { margin: 0; color: #2c3e50; }
                table { width: 100%; border-collapse: collapse; margin-bottom: 20px; }
                th, td { border: 1px solid #333; padding: 8px; text-align: center; font-size: 14px;}
                th { background-color: #f2f2f2; color: #333; }
                @media print { button { display: none; } }
            </style>
        </head>
        <body>
            <div class="header">
                <h1>${title}</h1>
                <p>تاريخ التقرير: ${new Date().toLocaleDateString('ar-EG')}</p>
            </div>
            <table>
                <thead>
                    <tr>${headers.map(h => `<th>${h}</th>`).join('')}</tr>
                </thead>
                <tbody>
                    ${data.map(row => `<tr>${row.map(cell => `<td>${cell !== undefined && cell !== null ? cell : '-'}</td>`).join('')}</tr>`).join('')}
                </tbody>
            </table>
            <div style="text-align: center; margin-top: 30px;">
                <button onclick="window.print()" style="padding: 10px 20px; font-size: 16px; cursor: pointer; background: #e67e22; border: none; color: #fff; font-weight: bold; border-radius: 5px;">🖨️ طباعة الآن</button>
            </div>
        </body>
        </html>
    `;

    showPreviewOverlay(printContent);
}

function handleInventoryExport(action) {
    const stockSearchQuery = document.getElementById('stockSearch') ? normalizeForSearch(document.getElementById('stockSearch').value) : '';
    const selectedWHFilter = document.getElementById('stockWHFilter') ? document.getElementById('stockWHFilter').value : 'ALL';
    const selectedGroupFilter = document.getElementById('stockGroupFilter') ? document.getElementById('stockGroupFilter').value : 'ALL';

    let filteredStockDb = db.filter(i => {
        const matchesSearch = !selectedStockItem ? normalizeForSearch(i.name).includes(stockSearchQuery) : i.name === selectedStockItem;
        const matchesGroup = selectedGroupFilter === 'ALL' || getItemGroup(i) === selectedGroupFilter;
        return matchesSearch && matchesGroup;
    });
    
    if (filteredStockDb.length === 0) return alert("⚠️ لا توجد بيانات جرد.");
    
    const title = selectedGroupFilter === 'ALL' ? "كشف الجرد العام - عصفور ستيل" : `كشف الجرد - مجموعة (${selectedGroupFilter}) - عصفور ستيل`;
    const headers = ["المادة", "المجموعة", "المستودع", "إجمالي الداخل (حزم)", "إجمالي الخارج (حزم)", "الرصيد المتاح (حزم)", "الوزن الحالي (كجم)"];
    let data = [];
    
    filteredStockDb.forEach(i => {
        let whList = selectedWHFilter === 'ALL' ? whs : [selectedWHFilter];
        whList.forEach(w => {
            let q = i.stocks && i.stocks[w] ? i.stocks[w] : 0;
            let wt = i.weights && i.weights[w] ? i.weights[w] : 0;
            
            let totalIn = logs.filter(l => l.name === i.name && l.type === 'داخل' && l.wh === w).reduce((sum, curr) => sum + curr.qty, 0);
            let totalOut = logs.filter(l => l.name === i.name && l.type === 'خارج' && l.wh === w).reduce((sum, curr) => sum + curr.qty, 0);

            if (q !== 0 || wt !== 0 || totalIn !== 0 || totalOut !== 0) {
                data.push([toArabicNumbers(i.name), toArabicNumbers(getItemGroup(i)), w, totalIn, totalOut, q, parseFloat(wt.toFixed(2))]);
            }
        });
    });
    
    if(data.length === 0) return alert("⚠️ لا توجد حركة على هذه المواد.");
    
    if (action === 'preview') {
        previewData(title, headers, data);
    } else {
        exportToBeautifulExcel(title, headers, data, "كشف_الجرد_العام");
    }
}

function handleAvailableExport(action) {
    const q = document.getElementById('invSearch') ? normalizeForSearch(document.getElementById('invSearch').value) : '';
    const selectedWHFilter = document.getElementById('invWHFilter') ? document.getElementById('invWHFilter').value : 'ALL';
    const selectedGroupFilter = document.getElementById('invGroupFilter') ? document.getElementById('invGroupFilter').value : 'ALL';

    let filteredInvDb = db.filter(i => {
        const matchesSearch = !selectedInventoryItem ? normalizeForSearch(i.name).includes(q) : i.name === selectedInventoryItem;
        const matchesGroup = selectedGroupFilter === 'ALL' || getItemGroup(i) === selectedGroupFilter;
        return matchesSearch && matchesGroup;
    });
    
    if (filteredInvDb.length === 0) return alert("⚠️ لا توجد بيانات متاحة.");
    
    const title = selectedGroupFilter === 'ALL' ? "تقرير الصافي المتاح للبيع - عصفور ستيل" : `تقرير المتاح للبيع - مجموعة (${selectedGroupFilter}) - عصفور ستيل`;
    const headers = ["اسم المادة", "المجموعة", "العدد المتبقي (حزم)", "الوزن المتبقي (كجم)"];
    let data = [];

    filteredInvDb.forEach(i => {
        let totalQty = selectedWHFilter === 'ALL' ? Object.values(i.stocks || {}).reduce((a, b) => a + b, 0) : (i.stocks && i.stocks[selectedWHFilter] ? i.stocks[selectedWHFilter] : 0);
        let totalWeight = selectedWHFilter === 'ALL' ? Object.values(i.weights || {}).reduce((a, b) => a + b, 0) : (i.weights && i.weights[selectedWHFilter] ? i.weights[selectedWHFilter] : 0);
        
        if (totalQty > 0) {
            data.push([toArabicNumbers(i.name), toArabicNumbers(getItemGroup(i)), totalQty, parseFloat(totalWeight.toFixed(2))]);
        }
    });

    if(data.length === 0) return alert("⚠️ لا توجد كميات متاحة.");
    
    if (action === 'preview') {
        previewData(title, headers, data);
    } else {
        exportToBeautifulExcel(title, headers, data, "تقرير_المتاح_للبيع");
    }
}

function handleLogsExport(action) {
    const typeF = document.getElementById('filterLogType').value;
    const whF = document.getElementById('filterLogWH').value;
    const senderF = normalizeForSearch(document.getElementById('filterLogSender').value);
    
    let logsToExport = logs.filter(l => {
        if(typeF !== 'ALL' && l.type !== typeF) return false;
        if(whF !== 'ALL' && l.wh !== whF) return false;
        if(selectedLogItem && l.name !== selectedLogItem) return false; 
        if(senderF && !normalizeForSearch(l.sender).includes(senderF)) return false;
        return true;
    });

    if(logsToExport.length === 0) return alert("⚠️ لا توجد حركات مطابقة للفلاتر.");

    const title = "أرشيف الحركات العامة والفواتير - عصفور ستيل";
    const headers = ["التاريخ", "رقم الفاتورة", "النوع", "المادة", "العدد", "المستودع", "الوزن", "الجهة/الزبون", "ملاحظات"];
    let data = [];

    logsToExport.forEach(l => {
        data.push([
            l.date,
            l.invoiceNum || "-",
            l.type,
            toArabicNumbers(l.name),
            l.qty,
            l.wh,
            parseFloat(l.weight.toFixed(2)),
            l.sender || "-",
            l.notes || "-"
        ]);
    });

    if (action === 'preview') {
        previewData(title, headers, data);
    } else {
        exportToBeautifulExcel(title, headers, data, "أرشيف_الحركات");
    }
}

// ===== تسجيل Service Worker لتحويل الموقع إلى تطبيق (PWA) =====
if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
        navigator.serviceWorker.register('sw.js').catch(function (err) {
            console.warn('Service Worker لم يُسجَّل:', err);
        });
    });
}
