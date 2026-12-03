/*
 * Client module of the Discord theme (The Lounge theme client API, version 1).
 *
 * The bits of Discord's layout that aren't just styling, added to core's slots:
 * the + and compass buttons on the server rail, server messages and channel
 * browser buttons by the server name, who you are in the user panel, "N online"
 * under a channel's name, and the close button of the settings modal.
 */

export default function setup(api) {
	if (api.version !== 1) {
		console.warn("Discord theme: unsupported theme API version", api.version);
		return;
	}

	const {h, computed, defineComponent, onMounted, onBeforeUnmount} = api.vue;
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
							h("span", {
								class: "user footer-avatar",
								"data-name": network.nick,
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
}
