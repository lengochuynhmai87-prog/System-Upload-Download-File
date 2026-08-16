// Cấu hình Supabase (giống handle.js)
const supabase_URL = "https://qetkvcxyvtvtrsvqnyhz.supabase.co";
const supabase_key = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFldGt2Y3h5dnR2dHJzdnFueWh6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODY1OTg3NTUsImV4cCI6MjEwMjE3NDc1NX0.HIeFymvPByRpZkKS4dqfhb6fUDOTbnXIYOJushITj8A";

const supabase_Client = supabase.createClient(supabase_URL, supabase_key);

// Toast Notification: showToast("Nội dung", "success" | "error" | "warning" | "info")
function showToast(message, type = "info", duration = 4000) {
    let container = document.getElementById("toastContainer");
    if (!container) {
        container = document.createElement("div");
        container.id = "toastContainer";
        document.body.appendChild(container);
    }

    const icons = {
        success: "fa-circle-check",
        error: "fa-circle-xmark",
        warning: "fa-triangle-exclamation",
        info: "fa-circle-info"
    };
    const icon = icons[type] || icons.info;

    const toast = document.createElement("div");
    toast.className = `toast toast-${type}`;
    toast.innerHTML = `
        <i class="fa-solid ${icon} toast-icon"></i>
        <span class="toast-message"></span>
        <button class="toast-close" aria-label="Đóng">&times;</button>
    `;
    toast.querySelector(".toast-message").textContent = message;

    container.appendChild(toast);

    requestAnimationFrame(() => {
        requestAnimationFrame(() => toast.classList.add("show"));
    });

    const remove = () => {
        toast.classList.remove("show");
        toast.classList.add("hide");
        setTimeout(() => toast.remove(), 250);
    };

    const timer = setTimeout(remove, duration);

    toast.querySelector(".toast-close").addEventListener("click", () => {
        clearTimeout(timer);
        remove();
    });
}

// Bật/tắt trạng thái loading (spinner) trên một nút
function setButtonLoading($btn, isLoading, loadingText) {
    if (isLoading) {
        if ($btn.data("original-html") === undefined) {
            $btn.data("original-html", $btn.html());
        }
        $btn.prop("disabled", true);
        const spinnerClass = $btn.attr("id") === "btnRegister" ? "btn-spinner spinner-dark" : "btn-spinner spinner-light";
        $btn.html(`<span class="${spinnerClass}"></span>${loadingText}`);
    } else {
        $btn.prop("disabled", false);
        $btn.html($btn.data("original-html"));
    }
}

$(function () {

    // Nếu đã đăng nhập rồi mà vào lại trang login -> đưa thẳng về index (hoặc tự đóng nếu mở từ tab khác)
    (async function checkExistingSession() {
        const { data: { session } } = await supabase_Client.auth.getSession();
        if (session) {
            if (window.opener) {
                window.close();
            } else {
                window.location.href = "index.html";
            }
        }
    })();

    // Đăng nhập bằng Supabase Auth thật (bắt buộc vì bucket lưu file là private)
    $("#btnLogin").on("click", async function () {
        const email = $("#email").val().trim();
        const password = $("#password").val();

        if (!email || !password) {
            showToast("Vui lòng nhập đầy đủ email và mật khẩu!", "warning");
            return;
        }

        const $btnLogin = $("#btnLogin");
        const $btnRegister = $("#btnRegister");

        setButtonLoading($btnLogin, true, "Đang đăng nhập...");
        $btnRegister.prop("disabled", true);

        const { data, error } = await supabase_Client.auth.signInWithPassword({
            email,
            password
        });

        if (error) {
            console.error("Đăng nhập lỗi:", error);
            showToast("Đăng nhập thất bại! " + error.message, "error");
            setButtonLoading($btnLogin, false);
            $btnRegister.prop("disabled", false);
            return;
        }

        console.log("Đăng nhập thành công:", data);

        // Trang này luôn được mở ở tab mới từ index.html -> đăng nhập xong thì tự đóng lại
        // Tab gốc sẽ tự cập nhật trạng thái khi được focus lại (xem handle.js)
        if (window.opener) {
            showToast("Đăng nhập thành công! Đang đóng tab này...", "success");
            // Đợi một chút để người dùng kịp thấy toast trước khi tab tự đóng
            setTimeout(() => window.close(), 1200);
        } else {
            // Trường hợp người dùng vào thẳng login.html (không qua tab index)
            window.location.href = "index.html";
        }
    });

    // Đăng ký tài khoản mới
    $("#btnRegister").on("click", async function () {
        const email = $("#email").val().trim();
        const password = $("#password").val();

        if (!email || !password) {
            showToast("Vui lòng nhập đầy đủ email và mật khẩu!", "warning");
            return;
        }

        const $btnLogin = $("#btnLogin");
        const $btnRegister = $("#btnRegister");

        setButtonLoading($btnRegister, true, "Đang đăng ký...");
        $btnLogin.prop("disabled", true);

        const { data, error } = await supabase_Client.auth.signUp({
            email,
            password
        });

        setButtonLoading($btnRegister, false);
        $btnLogin.prop("disabled", false);

        if (error) {
            console.error("Đăng ký lỗi:", error);
            showToast("Đăng ký thất bại! " + error.message, "error");
            return;
        }

        console.log("Đăng ký thành công:", data);
        showToast("Đăng ký thành công! Vui lòng kiểm tra email để xác nhận (nếu bật xác nhận email), sau đó đăng nhập lại.", "success", 6000);
    });

});