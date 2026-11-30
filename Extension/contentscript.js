function login(token) {
	function writeToken() {
		const iframe = document.createElement("iframe");
		document.body.appendChild(iframe);
		try {
			iframe.contentWindow.localStorage.token = `"${token}"`;
		} finally {
			iframe.remove();
		}
	}
	writeToken();
	setTimeout(() => {
		writeToken();
		location.reload();
	}, 50);
}

chrome.runtime.onMessage.addListener(function (message, sender, sendResponse) {
	if (message.message === "login") {
		login(message.token);
		sendResponse({ ok: true });
		return true;
	} else if (message.message === "readtoken") {
		/* 只把当前登录账号的 token 回给弹窗，不改动任何数据 */
		let token = "";
		try {
			token = (localStorage.getItem("token") || "").replaceAll('"', "");
		} catch (e) {
			const iframe = document.createElement("iframe");
			document.body.appendChild(iframe);
			try {
				token = (iframe.contentWindow.localStorage.getItem("token") || "").replaceAll('"', "");
			} finally {
				iframe.remove();
			}
		}
		sendResponse({ token });
		return true;
	}
});
