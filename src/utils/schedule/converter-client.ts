import { createScheduleZip, parseScheduleData } from "./converter";

export function initScheduleConverter(): void {
	const fileInput = document.getElementById(
		"fileInput",
	) as HTMLInputElement | null;
	const jsonInput = document.getElementById(
		"jsonInput",
	) as HTMLTextAreaElement | null;
	const tableNameInput = document.getElementById(
		"tableNameInput",
	) as HTMLInputElement | null;
	const convertBtn = document.getElementById(
		"convertBtn",
	) as HTMLButtonElement | null;
	const statusMessage = document.getElementById(
		"statusMessage",
	) as HTMLDivElement | null;

	if (
		!fileInput ||
		!jsonInput ||
		!tableNameInput ||
		!convertBtn ||
		!statusMessage ||
		convertBtn.dataset.bound === "true"
	) {
		return;
	}
	convertBtn.dataset.bound = "true";

	const errorMsg = statusMessage.querySelector(".error-msg") as HTMLDivElement;
	const loadingMsg = statusMessage.querySelector(
		".loading-msg",
	) as HTMLDivElement;
	const successMsg = statusMessage.querySelector(
		".success-msg",
	) as HTMLDivElement;

	function showStatus(
		type: "error" | "loading" | "success",
		message?: string,
	): void {
		statusMessage!.classList.remove("hidden");
		errorMsg.classList.add("hidden");
		loadingMsg.classList.add("hidden");
		successMsg.classList.add("hidden");

		if (type === "error") {
			errorMsg.classList.remove("hidden");
			errorMsg.textContent = message || "处理失败";
		} else if (type === "loading") {
			loadingMsg.classList.remove("hidden");
		} else {
			successMsg.classList.remove("hidden");
			successMsg.textContent = message || "下载成功！";
		}
	}

	fileInput.addEventListener("change", async (e) => {
		const file = (e.target as HTMLInputElement).files?.[0];
		if (!file) return;
		try {
			jsonInput.value = await file.text();
			showStatus("success", "文件已加载，点击转换按钮开始处理");
		} catch {
			showStatus("error", "读取文件失败");
		}
	});

	convertBtn.addEventListener("click", async () => {
		const content = jsonInput.value.trim();
		if (!content) {
			showStatus("error", "请先上传文件或粘贴 JSON 内容");
			return;
		}
		showStatus("loading");
		convertBtn.disabled = true;

		try {
			const parsedData = parseScheduleData(content, tableNameInput.value.trim());
			const zipBlob = await createScheduleZip(parsedData);
			const fileName = `schedule_${parsedData.tableConfig.tableName || "export"}_${new Date().toISOString().split("T")[0]}.zip`;
			const dlUrl = URL.createObjectURL(zipBlob);
			const a = document.createElement("a");
			a.href = dlUrl;
			a.download = fileName;
			document.body.appendChild(a);
			a.click();
			document.body.removeChild(a);
			URL.revokeObjectURL(dlUrl);
			showStatus("success", `已下载: ${fileName}`);
		} catch (error) {
			showStatus(
				"error",
				error instanceof Error ? error.message : "处理失败，请检查数据格式",
			);
		} finally {
			convertBtn.disabled = false;
		}
	});
}
