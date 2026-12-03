/*
 * Client module of the Discord theme (The Lounge theme client API, version 1).
 *
 * The bits of Discord's layout that aren't just styling, added to core's slots:
 * the + and compass buttons on the server rail, server messages and channel
 * browser buttons by the server name, who you are in the user panel, "N online"
 * under a channel's name, the close button of the settings modal, and the
 * profile popout when a name is clicked.
 */

export default function setup(api) {
	if (api.version !== 1) {
		console.warn("Discord theme: unsupported theme API version", api.version);
		return;
	}

	const {h, computed, defineComponent, onMounted, onBeforeUnmount, reactive, ref, watch} = api.vue;
	const {store, actions} = api;

	const iconButton = (className, label, onClick, extra = {}) =>
		h("button", {
			type: "button",
			class: className,
			title: label,
			"aria-label": label,
			onClick,
			...extra,
		});

	// The network being looked at, or the one looked at last
	const currentNetwork = () =>
		store.state.activeChannel?.network ||
		store.state.lastActiveChannel?.network ||
		store.state.networks[0];

	// The channel list's width, dragged from its right edge (desktop); kept in
	// this browser. Double-click puts it back.
	const widthKey = "thelounge.discord.sidebarWidth";
	const minWidth = 240;
	const maxWidth = 440;
	const defaultWidth = 303;
	const sidebarWidth = ref(defaultWidth);

	const setSidebarWidth = (width, save) => {
		sidebarWidth.value = Math.round(Math.min(maxWidth, Math.max(minWidth, width)));
		document.documentElement.style.setProperty("--dc-sidebar-user", `${sidebarWidth.value}px`);

		if (save) {
			try {
				localStorage.setItem(widthKey, String(sidebarWidth.value));
			} catch {
				// Private mode: it lasts for this page
			}
		}
	};

	try {
		const saved = Number(localStorage.getItem(widthKey));

		if (saved) {
			setSidebarWidth(saved, false);
		}
	} catch {
		// No storage: the default width
	}

	const SidebarResize = defineComponent({
		name: "DiscordSidebarResize",
		setup() {
			const dragging = ref(false);
			let startX = 0;
			let startWidth = 0;

			const onMove = (e) => setSidebarWidth(startWidth + e.clientX - startX, false);

			const onUp = (e) => {
				dragging.value = false;
				document.documentElement.classList.remove("sidebar-resizing");
				e.target.releasePointerCapture?.(e.pointerId);
				e.target.removeEventListener("pointermove", onMove);
				setSidebarWidth(sidebarWidth.value, true);
			};

			const onDown = (e) => {
				if (e.button !== 0) {
					return;
				}

				e.preventDefault();
				dragging.value = true;
				startX = e.clientX;
				startWidth = sidebarWidth.value;
				document.documentElement.classList.add("sidebar-resizing");
				e.target.setPointerCapture(e.pointerId);
				e.target.addEventListener("pointermove", onMove);
				e.target.addEventListener("pointerup", onUp, {once: true});
				e.target.addEventListener("pointercancel", onUp, {once: true});
			};

			const onKey = (e) => {
				const step = e.shiftKey ? 40 : 10;

				if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
					e.preventDefault();
					setSidebarWidth(sidebarWidth.value + (e.key === "ArrowLeft" ? -step : step), true);
				} else if (e.key === "Home" || e.key === "End") {
					e.preventDefault();
					setSidebarWidth(e.key === "Home" ? minWidth : maxWidth, true);
				}
			};

			return () =>
				h("div", {
					class: ["sidebar-resize", {dragging: dragging.value}],
					role: "separator",
					tabindex: 0,
					"aria-orientation": "vertical",
					"aria-label": "Resize channel list",
					"aria-valuemin": minWidth,
					"aria-valuemax": maxWidth,
					"aria-valuenow": sidebarWidth.value,
					title: "Drag to resize, double-click to reset",
					onPointerdown: onDown,
					onKeydown: onKey,
					onDblclick: () => setSidebarWidth(defaultWidth, true),
				});
		},
	});

	// Server rail: add a network, discover channels
	api.slots.register(
		"sidebar.rail.end",
		defineComponent({
			name: "DiscordRailActions",
			setup() {
				return () =>
					h("div", {class: "rail-actions"}, [
						iconButton("rail-action rail-add-network", "Add a network", () =>
							actions.navigate("Connect")
						),
						api.feature("discover")
							? iconButton("rail-action rail-browse", "Discover channels", () =>
									actions.navigate("Discover")
								)
							: null,
						h(SidebarResize),
					]);
			},
		})
	);

	// Right of the server name: server messages (the lobby), browse channels
	api.slots.register(
		"network.header",
		defineComponent({
			name: "DiscordServerHeaderButtons",
			props: {network: {type: Object, required: true}},
			setup(props) {
				const lobby = computed(() => props.network.channels[0]);

				return () => [
					iconButton(
						"network-lobby-open",
						`Server messages of ${props.network.name}`,
						() => actions.switchToChannel(lobby.value),
						{
							class: [
								"network-lobby-open",
								{active: store.state.activeChannel?.channel === lobby.value},
							],
						}
					),
					iconButton("network-browse", `Browse channels on ${props.network.name}`, () =>
						actions.browseChannels(props.network)
					),
				];
			},
		})
	);

	// User panel: avatar, nick and network, with a connection dot
	api.slots.register(
		"footer.start",
		defineComponent({
			name: "DiscordUserPanel",
			setup() {
				return () => {
					const network = currentNetwork();

					if (!network) {
						return null;
					}

					const connected = network.status.connected;

					return h(
						"div",
						{
							class: "footer-identity",
							"data-status": connected ? "online" : "offline",
							title: `${network.nick} on ${network.name}`,
						},
						[
							// data-network: avatar packages show your own avatar on it
							h("span", {
								class: "user footer-avatar",
								"data-name": network.nick,
								"data-network": network.uuid,
								"aria-hidden": "true",
							}),
							h("span", {class: "footer-names"}, [
								h("span", {class: "footer-nick"}, network.nick),
								h(
									"span",
									{class: "footer-status"},
									connected ? network.name : `${network.name} · disconnected`
								),
							]),
						]
					);
				};
			},
		})
	);

	// Under a channel's name (phones): "● 9 online", opens the member list
	api.slots.register(
		"chat.header.title",
		defineComponent({
			name: "DiscordOnlineCount",
			props: {
				network: {type: Object, required: true},
				channel: {type: Object, required: true},
			},
			setup(props) {
				const online = computed(() => props.channel.users.filter((u) => !u.away).length);

				return () =>
					props.channel.type === "channel"
						? h(
								"button",
								{
									type: "button",
									class: "title-online",
									"aria-label": `${online.value} online, show the member list`,
									onClick: actions.toggleUserlist,
								},
								`${online.value} online`
							)
						: null;
			},
		})
	);

	// Settings and Help are modals over the app: × / Esc back to the conversation
	for (const [slot, label] of [
		["settings.top", "Close settings"],
		["help.top", "Close help"],
	]) {
		api.slots.register(
			slot,
			defineComponent({
				name: "DiscordWindowClose",
				setup() {
					// Esc in "Find a setting" clears the search first. Core empties the box
					// before this listener runs, so look at it on the way down.
					let clearingSearch = false;
					const onKeyCapture = (e) => {
						clearingSearch = Boolean(e.target?.closest?.(".settings-search") && e.target.value);
					};
					const onKey = (e) => {
						if (e.key === "Escape" && !e.defaultPrevented && !clearingSearch) {
							actions.backToConversation();
						}
					};

					onMounted(() => {
						document.addEventListener("keydown", onKeyCapture, true);
						document.addEventListener("keydown", onKey);
					});
					onBeforeUnmount(() => {
						document.removeEventListener("keydown", onKeyCapture, true);
						document.removeEventListener("keydown", onKey);
					});

					return () =>
						h(
							"button",
							{
								type: "button",
								class: "window-close",
								"aria-label": label,
								onClick: actions.backToConversation,
							},
							[h("span", {class: "window-close-key", "aria-hidden": "true"}, "ESC")]
						);
				},
			})
		);
	}

	// Profile popout: a left-click on a name shows who they are next to it,
	// tinted with their avatar's colour; right-click still opens the menu
	if (api.hooks && api.profiles && api.components?.ProfileCard) {
		const popout = reactive({nick: null, channelId: null, anchor: null});
		const close = () => Object.assign(popout, {nick: null, channelId: null, anchor: null});

		api.hooks.register("nick.click", ({element, nick, channel}) => {
			if (!channel) {
				return false;
			}

			if (popout.nick?.toLowerCase() === nick.toLowerCase() && popout.channelId === channel.id) {
				close();
			} else {
				const {top, left, right} = element.getBoundingClientRect();
				Object.assign(popout, {nick, channelId: channel.id, anchor: {top, left, right}});
			}

			return true;
		});

		api.slots.register(
			"chat.overlay",
			defineComponent({
				name: "DiscordProfilePopout",
				props: {
					network: {type: Object, required: true},
					channel: {type: Object, required: true},
				},
				setup(props) {
					const element = ref(null);
					const text = ref("");
					const size = ref({width: 300, height: 0});
					const open = computed(() => !!popout.nick && popout.channelId === props.channel.id);

					// Left of the name when it's on the right half (the member list),
					// else right of it; moved up to stay on screen
					const position = computed(() => {
						const {anchor} = popout;

						if (!anchor) {
							return {};
						}

						const {width, height} = size.value;
						const left =
							anchor.left > window.innerWidth / 2 ? anchor.left - width - 16 : anchor.right + 16;
						const top = Math.min(anchor.top, window.innerHeight - height - 8);
						return {
							left: `${Math.max(8, Math.min(left, window.innerWidth - width - 8))}px`,
							top: `${Math.max(8, top)}px`,
						};
					});

					const observer = new ResizeObserver(([entry]) => {
						const {width, height} = entry.target.getBoundingClientRect();
						size.value = {width, height};
					});

					// A press outside closes it; one on the name is left to its click,
					// which toggles it
					const onPointerDown = (e) => {
						const target = e.target;

						if (
							element.value?.contains(target) ||
							target?.closest?.("#context-menu-container") ||
							(target?.closest?.(".user[data-name]")?.dataset.name || "").toLowerCase() ===
								popout.nick?.toLowerCase()
						) {
							return;
						}

						close();
					};

					const onKey = (e) => {
						if (e.key === "Escape") {
							close();
						}
					};

					watch(element, (el, old) => {
						if (old) {
							observer.unobserve(old);
						}

						if (el) {
							observer.observe(el);
						}
					});

					watch(open, (isOpen) => {
						text.value = "";
						const method = isOpen ? "addEventListener" : "removeEventListener";
						document[method]("pointerdown", onPointerDown, true);
						document[method]("keydown", onKey);
						window[method]("resize", close);
					});

					watch(() => props.channel.id, close);

					onBeforeUnmount(() => {
						observer.disconnect();
						document.removeEventListener("pointerdown", onPointerDown, true);
						document.removeEventListener("keydown", onKey);
						window.removeEventListener("resize", close);
					});

					const send = (e) => {
						e.preventDefault();
						actions.openConversation(props.network, popout.nick, text.value);
						close();
					};

					return () => {
						if (!open.value) {
							return null;
						}

						const nick = popout.nick;

						return h(
							"div",
							{
								ref: element,
								class: "profile-popout",
								role: "dialog",
								"aria-label": `Profile of ${nick}`,
								style: position.value,
							},
							[
								// The member row stays lit while its popout is open (its colour stays:
								// fallback avatars are filled with it)
								h(
									"style",
									`#chat .userlist .user[data-name="${CSS.escape(nick)}" i]{background:var(--dc-mod-selected)}`
								),
								h(
									api.components.ProfileCard,
									{network: props.network, channel: props.channel, nick},
									() =>
										h("form", {class: "profile-popout-message", onSubmit: send}, [
											h("input", {
												class: "input",
												type: "text",
												placeholder: `Message @${nick}`,
												"aria-label": `Message ${nick}`,
												maxlength: 2000,
												value: text.value,
												onInput: (e) => (text.value = e.target.value),
											}),
										])
								),
							]
						);
					};
				},
			})
		);
	}
}
