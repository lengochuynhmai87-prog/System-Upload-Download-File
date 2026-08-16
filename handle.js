// 1. Khai báo biến cấu hình ở ĐẦU FILE
const supabase_URL = "https://qetkvcxyvtvtrsvqnyhz.supabase.co";
const supabase_key = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFldGt2Y3h5dnR2dHJzdnFueWh6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODY1OTg3NTUsImV4cCI6MjEwMjE3NDc1NX0.HIeFymvPByRpZkKS4dqfhb6fUDOTbnXIYOJushITj8A";

const supabase_Client = supabase.createClient(supabase_URL, supabase_key);
const BUCKET_NAME = "btlCloud";

let selectedFile = null;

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

// Chia sẻ file: tạo Signed URL (link tạm, riêng tư) có hiệu lực 3600 giây (60 phút)
// rồi tự động copy vào clipboard của người dùng.
// filePath phải là đường dẫn lưu trên Storage (bao gồm tiền tố timestamp), không phải tên hiển thị.
async function shareFile(filePath) {
    const { data: { session } } = await supabase_Client.auth.getSession();
    if (!session) {
        showToast("Bạn chưa đăng nhập! Đang chuyển hướng...", "warning");
        openLoginTab();
        return;
    }

    const { data, error } = await supabase_Client
        .storage
        .from(BUCKET_NAME)
        .createSignedUrl(filePath, 3600); // 3600 giây = 60 phút

    if (error) {
        console.error("Lỗi tạo link chia sẻ:", error);
        showToast("Không thể tạo link chia sẻ! " + error.message, "error");
        return;
    }

    const signedUrl = data.signedUrl;

    try {
        await navigator.clipboard.writeText(signedUrl);
        showToast("Đã sao chép link chia sẻ! Link có hiệu lực trong 60 phút.", "success");
    } catch (err) {
        console.error("Lỗi copy clipboard:", err);
        // Một số trình duyệt/ngữ cảnh (không phải HTTPS, chưa cấp quyền...) chặn Clipboard API
        // -> hiển thị link để người dùng tự copy thủ công
        prompt("Không thể tự động sao chép. Hãy copy link bên dưới:", signedUrl);
    }
}
// Gán ra window để có thể gọi trực tiếp qua onclick="shareFile('...')" nếu cần
window.shareFile = shareFile;

// Upload file lên Supabase Storage bằng XMLHttpRequest để lấy được % tiến trình thật
// (SDK supabase-js dùng fetch() nên không hỗ trợ sự kiện progress)
function uploadFileWithProgress(path, file, accessToken, onProgress) {
    return new Promise((resolve, reject) => {
        const url = `${supabase_URL}/storage/v1/object/${BUCKET_NAME}/${encodeURIComponent(path)}`;
        const xhr = new XMLHttpRequest();

        xhr.open("POST", url, true);
        xhr.setRequestHeader("Authorization", `Bearer ${accessToken}`);
        xhr.setRequestHeader("apikey", supabase_key);
        xhr.setRequestHeader("x-upsert", "true");
        xhr.setRequestHeader("cache-control", "3600");
        xhr.setRequestHeader("Content-Type", file.type || "application/octet-stream");

        xhr.upload.onprogress = function (event) {
            if (event.lengthComputable && onProgress) {
                const percent = Math.round((event.loaded / event.total) * 100);
                onProgress(percent);
            }
        };

        xhr.onload = function () {
            if (xhr.status >= 200 && xhr.status < 300) {
                resolve(xhr.responseText);
            } else {
                let message = "Upload thất bại (mã lỗi " + xhr.status + ")";
                try {
                    const parsed = JSON.parse(xhr.responseText);
                    message = parsed.message || parsed.error || message;
                } catch (e) { /* giữ nguyên message mặc định */ }
                reject(new Error(message));
            }
        };

        xhr.onerror = function () {
            reject(new Error("Lỗi kết nối mạng khi upload."));
        };

        xhr.send(file);
    });
}

// Escape HTML để tránh lỗi khi tên file chứa ký tự đặc biệt
function escapeHtml(str) {
    return $("<div>").text(str).html();
}

// Bỏ tiền tố "<timestamp>_" để hiển thị tên file gốc cho người dùng
function getDisplayName(storedName) {
    return storedName.replace(/^\d+_/, "");
}

// Định dạng dung lượng file (byte -> KB/MB...)
function formatSize(bytes) {
    if (!bytes && bytes !== 0) return "";
    if (bytes < 1024) return bytes + " B";
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
    return (bytes / (1024 * 1024)).toFixed(1) + " MB";
}

// Định dạng ngày giờ upload
function formatDate(isoString) {
    if (!isoString) return "";
    const d = new Date(isoString);
    return d.toLocaleString("vi-VN", {
        day: "2-digit", month: "2-digit", year: "numeric",
        hour: "2-digit", minute: "2-digit"
    });
}

// Chọn icon theo phần mở rộng file
function getFileIcon(filename) {
    const ext = filename.split(".").pop().toLowerCase();
    const map = {
        pdf: "fa-file-pdf",
        doc: "fa-file-word", docx: "fa-file-word",
        xls: "fa-file-excel", xlsx: "fa-file-excel",
        ppt: "fa-file-powerpoint", pptx: "fa-file-powerpoint",
        zip: "fa-file-zipper", rar: "fa-file-zipper",
        png: "fa-file-image", jpg: "fa-file-image", jpeg: "fa-file-image", gif: "fa-file-image", webp: "fa-file-image",
        mp3: "fa-file-audio", wav: "fa-file-audio",
        mp4: "fa-file-video", mov: "fa-file-video",
        txt: "fa-file-lines"
    };
    return map[ext] || "fa-file";
}

// 3. TẢI VÀ HIỂN THỊ LỊCH SỬ TỆP (đọc trực tiếp từ Supabase Storage, cần đăng nhập vì bucket private)
async function loadHistory() {
    const $history = $("#history");
    $history.find(".file-item, .file-empty, .file-loading").remove();

    const { data: { session } } = await supabase_Client.auth.getSession();
    if (!session) {
        $history.append('<div class="file-empty">Vui lòng đăng nhập để xem lịch sử tệp.</div>');
        return;
    }

    $history.append('<div class="file-loading">Đang tải danh sách file...</div>');

    const { data, error } = await supabase_Client
        .storage
        .from(BUCKET_NAME)
        .list("", {
            limit: 100,
            sortBy: { column: "created_at", order: "desc" }
        });

    $history.find(".file-loading").remove();

    if (error) {
        console.error("Lỗi tải lịch sử:", error);
        $history.append('<div class="file-empty">Không thể tải lịch sử tệp.</div>');
        return;
    }

    // Bỏ các entry không phải file thật: placeholder của thư mục trống, v.v.
    const files = (data || []).filter(item => item.id && item.name !== ".emptyFolderPlaceholder");

    if (files.length === 0) {
        $history.append('<div class="file-empty">Chưa có tệp nào được lưu.</div>');
        return;
    }

    files.forEach(item => {
        const displayName = getDisplayName(item.name);
        const size = formatSize(item.metadata?.size);
        const date = formatDate(item.created_at);
        const icon = getFileIcon(displayName);
        const metaText = [size, date].filter(Boolean).join(" • ");

        const $row = $(`
            <div class="file-item" data-path="${escapeHtml(item.name)}" data-display="${escapeHtml(displayName)}">
                <i class="fa-solid ${icon} file-icon"></i>
                <div class="file-info">
                    <div class="file-name">${escapeHtml(displayName)}</div>
                    <div class="file-meta">${metaText}</div>
                </div>
                <button class="btnShare" title="Chia sẻ (link tạm 60 phút)">
                    <i class="fa-solid fa-share-nodes"></i>
                </button>
                <button class="btnDownload" title="Tải về máy">
                    <i class="fa-solid fa-download"></i>
                </button>
                <button class="btnDelete" title="Xóa file">
                    <i class="fa-solid fa-trash"></i>
                </button>
            </div>
        `);

        $history.append($row);
    });
}

// Mở trang đăng nhập ở TAB MỚI, không rời khỏi trang hiện tại
function openLoginTab() {
    window.open("login.html", "_blank");
}
// Cập nhật icon/menu ở header theo trạng thái đăng nhập (session Supabase thật)
async function updateUserArea() {
    const { data: { session } } = await supabase_Client.auth.getSession();

    if (session) {
        const userEmail = session.user.email;
        $("#userLabel").text(userEmail.split("@")[0]);
        $("#userEmailText").text(userEmail);
    } else {
        $("#userLabel").text("Đăng nhập");
        $("#userEmailText").text("");
        $("#userMenu").removeClass("open");
    }
}

$(function () {

    // Khởi tạo trạng thái icon đăng nhập trên header, rồi mới tải lịch sử tệp
    // (đợi để đảm bảo session đã sẵn sàng trước khi gọi Storage API trên bucket private)
    updateUserArea().then(function () {
        loadHistory();
    });

    // Bấm icon tài khoản trên header
    $("#userBtn").on("click", async function (e) {
        e.stopPropagation();
        const { data: { session } } = await supabase_Client.auth.getSession();

        if (!session) {
            // Chưa đăng nhập -> đưa thẳng tới trang đăng nhập
            openLoginTab();
            return;
        }

        // Đã đăng nhập -> mở/đóng menu tài khoản
        $("#userMenu").toggleClass("open");
    });

    // Đóng menu tài khoản khi click ra ngoài
    $(document).on("click", function () {
        $("#userMenu").removeClass("open");
    });

    $("#userMenu").on("click", function (e) {
        e.stopPropagation();
    });

    // Đăng xuất
    $("#btnLogout").on("click", async function () {
        await supabase_Client.auth.signOut();
        await updateUserArea();
        $("#userMenu").removeClass("open");
        showToast("Đã đăng xuất!", "info");
        loadHistory();
    });

    // Tự động cập nhật lại trạng thái đăng nhập + lịch sử tệp khi quay lại tab này
    // (ví dụ sau khi đăng nhập xong ở tab mới rồi chuyển về)
    window.addEventListener("focus", function () {
        updateUserArea().then(function () {
            loadHistory();
        });
    });

    // Bấm Tải lên
    $("#upload").on("click", function () {
        $("#fileInput").trigger("click");
    });

    // Chọn file
    $("#fileInput").on("change", function () {
        selectedFile = this.files[0];

        if (selectedFile) {
            $("#current").text(selectedFile.name);
            console.log("Đã chọn:", selectedFile.name);
        }
    });

    // Bấm OK để upload
    $(".btnOK").on("click", async function () {

        if (!selectedFile) {
            showToast("Bạn chưa chọn file!", "warning");
            return;
        }

        // KIỂM TRA ĐĂNG NHẬP NGAY KHI BẤM OK (bắt buộc vì bucket lưu file là private, cần session thật)
        const { data: { session } } = await supabase_Client.auth.getSession();

        if (!session) {
            showToast("Bạn chưa đăng nhập! Đang chuyển hướng...", "warning");
            openLoginTab();
            return; // dừng, không upload
        }

        console.log("User đang đăng nhập:", session.user.email);
        console.log("Đang upload...");

        // CHUẨN HÓA TÊN FILE: Loại bỏ tiếng Việt có dấu, khoảng trắng và ký tự đặc biệt
        // Ví dụ: "Báo cáo final.pdf" -> "1710000000000_Bao_cao_final.pdf"
        const cleanFileName = selectedFile.name
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "") // Bỏ dấu tiếng Việt
            .replace(/đ/g, "d").replace(/Đ/g, "D")
            .replace(/[^a-zA-Z0-9.-]/g, "_"); // Thay khoảng trắng và ký tự lạ bằng '_'

        const finalPath = `${Date.now()}_${cleanFileName}`;

        console.log("Tên file gửi lên Supabase:", finalPath);

        const $btnOK = $(this);
        const $progressWrap = $("#uploadProgress");
        const $progressBar = $("#uploadProgressBar");
        const $progressText = $("#uploadProgressText");

        // Hiện thanh tiến trình, reset về 0%
        $progressBar.removeClass("error").css("width", "0%");
        $progressText.text("0%");
        $progressWrap.addClass("active");
        $btnOK.prop("disabled", true);
        $("#upload").css("pointer-events", "none").css("opacity", "0.6");

        try {
            await uploadFileWithProgress(finalPath, selectedFile, session.access_token, function (percent) {
                $progressBar.css("width", percent + "%");
                $progressText.text(percent + "%");
            });

            console.log("Upload thành công:", finalPath);

            // Reset trạng thái chọn file và làm mới khung lịch sử tệp
            selectedFile = null;
            $("#fileInput").val("");
            $("#current").text("");
            loadHistory();

            // Giữ thanh tiến trình ở 100% một chút rồi ẩn đi
            setTimeout(function () {
                $progressWrap.removeClass("active");
            }, 700);

        } catch (error) {
            console.error("Upload lỗi:", error);
            $progressBar.addClass("error");
            $progressText.text("Lỗi");
            showToast("Upload thất bại! " + error.message, "error");

        } finally {
            $btnOK.prop("disabled", false);
            $("#upload").css("pointer-events", "auto").css("opacity", "1");
        }
    });

    // Bấm nút chia sẻ ở khung lịch sử tệp
    $("#history").on("click", ".btnShare", async function () {
        const $btn = $(this);
        const $item = $btn.closest(".file-item");
        const path = $item.data("path");

        $btn.prop("disabled", true);
        await shareFile(path);
        $btn.prop("disabled", false);
    });

    // Bấm nút tải về ở khung lịch sử tệp
    $("#history").on("click", ".btnDownload", async function () {
        const $btn = $(this);
        const $item = $btn.closest(".file-item");
        const path = $item.data("path");
        const displayName = $item.data("display");

        $btn.prop("disabled", true);

        const { data, error } = await supabase_Client
            .storage
            .from(BUCKET_NAME)
            .download(path);

        $btn.prop("disabled", false);

        if (error) {
            console.error("Lỗi tải file:", error);
            showToast("Tải file thất bại! " + error.message, "error");
            return;
        }

        // Tạo link tạm để trình duyệt tải file về máy với tên gốc
        const url = URL.createObjectURL(data);
        const a = document.createElement("a");
        a.href = url;
        a.download = displayName;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
    });

    // Bấm nút xóa ở khung lịch sử tệp
    $("#history").on("click", ".btnDelete", async function () {
        // Yêu cầu đăng nhập thật trước khi cho xóa
        const { data: { session } } = await supabase_Client.auth.getSession();
        if (!session) {
            showToast("Bạn chưa đăng nhập! Đang chuyển hướng...", "warning");
            openLoginTab();
            return;
        }

        const $btn = $(this);
        const $item = $btn.closest(".file-item");
        const path = $item.data("path");
        const displayName = $item.data("display");

        const confirmDelete = confirm(`Bạn có chắc muốn xóa file "${displayName}"? Hành động này không thể hoàn tác.`);
        if (!confirmDelete) return;

        $btn.prop("disabled", true);

        const { error } = await supabase_Client
            .storage
            .from(BUCKET_NAME)
            .remove([path]);

        if (error) {
            console.error("Lỗi xóa file:", error);
            showToast("Xóa file thất bại! " + error.message, "error");
            $btn.prop("disabled", false);
            return;
        }

        console.log("Đã xóa file:", path);

        // Xóa dòng khỏi giao diện ngay, không cần chờ tải lại toàn bộ danh sách
        $item.fadeOut(150, function () {
            $item.remove();
            if ($("#history .file-item").length === 0) {
                $("#history").append('<div class="file-empty">Chưa có tệp nào được lưu.</div>');
            }
        });
    });

});