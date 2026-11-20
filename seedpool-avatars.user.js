// ==UserScript==
// @name         Seedpool avatars for The Lounge
// @namespace    https://github.com/fHori/thelounge-theme-discord
// @version      0.2.1
// @description  Lets your Lounge server fetch Seedpool profile pictures through your own Seedpool login. The server decides what to fetch, limits it to 5 a minute and caches the images.
// @author       fHori
// @match        *://*/*
// @connect      seedpool.org
// @grant        GM_xmlhttpRequest
// @run-at       document-idle
// @noframes
// ==/UserScript==

/*
 * This script is only a fetcher. Your Lounge server (with tracker avatars enabled) decides who to
 * look up, keeps it to at most 5 lookups a minute, and caches the images on disk for all your
 * devices. When it wants an avatar, the Lounge page asks this script, which fetches it from
 * seedpool.org with your Seedpool login (the page itself can't), and hands it back.
 *
 * Safety: it only fetches Seedpool avatar addresses, at most one every 10 seconds whatever the
 * page asks, and only on pages that are The Lounge.
 *
 * Page ↔ script messages are window events carrying JSON strings:
 *   page → "tl-avatar-fetcher-ping", script → "tl-avatar-fetcher-ready" {hosts}
 *   page → "tl-avatar-fetch" {id, url, ifModifiedSince?}
 *   script → "tl-avatar-result" {id, status, contentType, lastModified, finalUrl, dataUrl?}
 */

(() => {
	"use strict";

	// The Lounge's page says so from the start (the app itself renders later)
	if (!document.querySelector('meta[name="application-name"][content="The Lounge"]')) {
		return;
	}

	const HOSTS = ["seedpool.org"];
	const ALLOWED_PREFIX = "https://seedpool.org/authenticated-images/user-avatars/";
	const MIN_GAP_MS = 10000;
	const MAX_BYTES = 512 * 1024;

	let lastFetchAt = 0;

	const send = (name, payload) => window.dispatchEvent(new CustomEvent(name, {detail: JSON.stringify(payload)}));
	const announce = () => send("tl-avatar-fetcher-ready", {hosts: HOSTS});

	const header = (raw, name) => {
		const m = new RegExp("^" + name + ":\\s*(.*)$", "im").exec(raw || "");
		return m ? m[1].trim() : "";
	};

	const blobToDataUrl = (blob) =>
		new Promise((resolve) => {
			const r = new FileReader();
			r.onload = () => resolve(typeof r.result === "string" ? r.result : "");
			r.onerror = () => resolve("");
			r.readAsDataURL(blob);
		});

	window.addEventListener("tl-avatar-fetcher-ping", announce);

	window.addEventListener("tl-avatar-fetch", (e) => {
		let job;

		try {
			job = JSON.parse(e.detail);
		} catch {
			return;
		}

		if (!job || typeof job.id !== "string" || typeof job.url !== "string") {
			return;
		}

		const reply = (r) => send("tl-avatar-result", {id: job.id, ...r});

		if (!job.url.startsWith(ALLOWED_PREFIX) || job.url.length > 512) {
			return reply({status: 0});
		}

		const now = Date.now();

		if (now - lastFetchAt < MIN_GAP_MS) {
			return reply({status: 0});
		}

		lastFetchAt = now;

		const headers = {};

		if (typeof job.ifModifiedSince === "string" && job.ifModifiedSince.length < 64) {
			headers["If-Modified-Since"] = job.ifModifiedSince;
		}

		GM_xmlhttpRequest({
			method: "GET",
			url: job.url,
			headers,
			responseType: "blob",
			timeout: 30000,
			onload: async (res) => {
				const contentType = header(res.responseHeaders, "content-type");
				const result = {
					status: res.status,
					contentType,
					lastModified: header(res.responseHeaders, "last-modified"),
					finalUrl: res.finalUrl || job.url,
				};

				if (res.status === 200 && /^image\//i.test(contentType) && res.response && res.response.size <= MAX_BYTES) {
					result.dataUrl = await blobToDataUrl(res.response);
				}

				reply(result);
			},
			onerror: () => reply({status: 0}),
			ontimeout: () => reply({status: 0}),
		});
	});

	announce();
})();
