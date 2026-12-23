			const CHANGELOG_ENTRIES = [
				{ version: "v0.27.0", date: "2026-12-23", groups: [
					{ title: "changelogGroupFeature", items: ["changelog0270NoteDeletedImageRef", "changelog0270NoteFindReplace", "changelog0270DialogTabs", "changelog0270ContextActivity"] },
					{ title: "changelogGroupExperience", items: ["changelog0261GitFilesStates", "changelog0270CommitAiHint", "changelog0270OfficialBackReturn", "changelog0270PluginUpdateReturn", "changelog0270OutputsPath"] },
					{ title: "changelogGroupUi", items: ["changelog0270DialogsUi", "changelog0270ModulesUi", "changelog0270SubagentsName"] },
					{ title: "changelogGroupFix", items: ["changelog0270CommitRefresh", "changelog0270GraphCopyMessage", "changelog0270ContextBreakdownImages", "changelog0270ContextCompactBar", "changelog0270GitSafety", "changelog0270GitCompatibility", "changelog0270DesktopFileSafety", "changelog0270ContextActivityFix", "changelog0270HudFlicker"] },
					{ title: "changelogGroupOther", items: ["changelog0270Maintenance"] },
				] },
				{ version: "v0.26.0", date: "2026-12-19", groups: [
					{ title: "changelogGroupFeature", items: ["changelog0260GitFilesPanel", "changelog0260PlansDestination", "changelog0260GitLocalChanges"] },
					{ title: "changelogGroupExperience", items: ["changelog0260ListDialogs", "changelog0260PlanFloat", "changelog0260NoteEditor"] },
					{ title: "changelogGroupChange", items: ["changelog0260ListSettings", "changelog0260NoteDestination", "changelog0260NoteReferences"] },
					{ title: "changelogGroupFix", items: ["changelog0260DropdownEllipsis"] },
				] },
				{ version: "v0.25.10", date: "2026-12-19", groups: [
					{ title: "changelogGroupUi", items: ["changelog02510GitPromptToast"] },
					{ title: "changelogGroupFix", items: ["changelog02510TimelineCarryover", "changelog02510GitGraphMessage"] },
				] },
				{ version: "v0.25.9", date: "2026-12-19", groups: [
					{ title: "changelogGroupFeature", items: ["changelog0259Timeline"] },
					{ title: "changelogGroupExperience", items: ["changelog0259NotePreview"] },
					{ title: "changelogGroupUi", items: ["changelog0259NoteMenu", "changelog0259GitLocalFile", "changelog0259HudIcons", "changelog0259PluginBadge"] },
					{ title: "changelogGroupFix", items: ["changelog0259NoteScroll", "changelog0259GitMultilineCommit"] },
				] },
				{ version: "v0.25.8", date: "2026-12-18", groups: [
					{ title: "changelogGroupFeature", items: ["changelog0258NoteImageCopy", "changelog0258GitShowFiles"] },
					{ title: "changelogGroupExperience", items: ["changelog0258HandoffName"] },
					{ title: "changelogGroupUi", items: ["changelog0258LocalChanges", "changelog0258SubagentRows", "changelog0258PlanRows", "changelog0258TaskIcons", "changelog0258TitleCounts"] },
				] },
				{ version: "v0.25.7", date: "2026-12-18", groups: [
					{ title: "changelogGroupUi", items: ["changelog0257NativePluginUpdate"] },
				] },
				{ version: "v0.25.6", date: "2026-12-17", groups: [
					{ title: "changelogGroupFeature", items: ["changelog0256PluginUpdate", "changelog0256NoteClear"] },
					{ title: "changelogGroupExperience", items: ["changelog0256NoteHeight", "changelog0256TasksComplete"] },
					{ title: "changelogGroupFix", items: ["changelog0256ContextBar", "changelog0256NoteComposition", "changelog0256NoteImageScroll"] },
				] },
				{ version: "v0.25.5", date: "2026-12-17", groups: [
					{ title: "changelogGroupFix", items: ["changelog0255GitWriteLatency"] },
				] },
				{ version: "v0.25.4", date: "2026-12-17", groups: [
					{ title: "changelogGroupFeature", items: ["changelog0254PluginAbnormal", "changelog0254PluginPrerelease", "changelog0254NoteComposerToggle"] },
					{ title: "changelogGroupChange", items: ["changelog0254PluginStartupCheck"] },
					{ title: "changelogGroupFix", items: ["changelog0254HudReopen", "changelog0254HudStartup", "changelog0254GitHoverStatus", "changelog0254GitLineCounts", "changelog0254PtcOutputs", "changelog0254PatchOutputs", "changelog0254PresentDeliveries"] },
				] },
				{ version: "v0.25.3", date: "2026-12-16", groups: [
					{ title: "changelogGroupFeature", items: ["changelog0253CompactingStatus", "changelog0253ComposerNote", "changelog0253NoteImageRefs"] },
					{ title: "changelogGroupExperience", items: ["changelog0253ContextHover", "changelog0253NoteDragGuard", "changelog0253HoverImmediate", "changelog0253OutputsPreview"] },
					{ title: "changelogGroupUi", items: ["changelog0253WorkspaceIcon", "changelog0253FoldedTip", "changelog0253NoteCount", "changelog0253GitCount", "changelog0253GraphTip"] },
					{ title: "changelogGroupChange", items: ["changelog0253AlwaysKeepBar"] },
					{ title: "changelogGroupFix", items: ["changelog0253WidthGuard", "changelog0253NoteCancelFocus", "changelog0253McpGear", "changelog0253CompactionClear", "changelog0253HoverReset"] },
				] },
				{ version: "v0.25.2", date: "2026-12-16", groups: [
					{ title: "changelogGroupExperience", items: ["changelog0252StaticStatus", "changelog0252HoverElapsed", "changelog0252Handoff", "changelog0252HandoffScope", "changelog0252HeaderIcon", "changelog0252ViewAll"] },
					{ title: "changelogGroupFix", items: ["changelog0252NotePick"] },
				] },
				{ version: "v0.25.1", date: "2026-12-15", groups: [
					{ title: "changelogGroupFeature", items: ["changelog0251StatusElapsed"] },
					{ title: "changelogGroupExperience", items: ["changelog0251HoverSurface", "changelog0251HoverInfo", "changelog0251HoverOutside", "changelog0251HoverDismiss"] },
				] },
				{ version: "v0.25.0", date: "2026-12-15", groups: [
					{ title: "changelogGroupFeature", items: ["changelog0243DotsSession", "changelog0243DotsRows", "changelog0243PageSize", "changelog0243ViewAll", "changelog0250Connectors", "changelog0250Gear"] },
					{ title: "changelogGroupExperience", items: ["changelog0243HoverCards", "changelog0243HoverCardRows", "changelog0243Tooltip", "changelog0250RowStyle"] },
					{ title: "changelogGroupChange", items: ["changelog0243NoPopup"] },
					{ title: "changelogGroupFix", items: ["changelog0243NoteSpace", "changelog0243Compacting", "changelog0250ManagerRows"] },
				] },
				{ version: "v0.24.2", date: "2026-12-14", groups: [
					{ title: "changelogGroupExperience", items: ["changelog0242SidebarUx"] },
					{ title: "changelogGroupChange", items: ["changelog0242ChatTabOnly"] },
					{ title: "changelogGroupFix", items: ["changelog0242ResetDefaults"] },
				] },
				{ version: "v0.24.1", date: "2026-12-14", groups: [
					{ title: "changelog0241GroupPanel", items: ["changelog0241OfficialOrder", "changelog0241OfficialRetry", "changelog0241OfficialDock", "changelog0241HudSwitch", "changelog0241OfficialPress", "changelog0241HudRestore", "changelog0241OfficialYield", "changelog0241SidebarRestore", "changelog0241DesktopFiles"] },
					{ title: "changelog0241GroupLook", items: ["changelog0241SmoothReset", "changelog0241NarrowOverlay"] },
					{ title: "changelog0241GroupNote", items: ["changelog0241NoteAlign", "changelog0241NoteCompose"] },
				] },
				{ version: "v0.24.0", date: "2026-12-13", groups: [
					{ title: "changelog0240GroupPanel", items: ["changelog0240OfficialPriority", "changelog0240OfficialRestore", "changelog0240OfficialJudge", "changelog0240OfficialDegrade"] },
				] },
				{ version: "v0.23.3", date: "2026-12-12", groups: [
					{ title: "changelog0233GroupPlugins", items: ["changelog0233PendingBadge", "changelog0233PendingFirst"] },
					{ title: "changelog0233GroupNote", items: ["changelog0233NoteAt", "changelog0233NoteSlash", "changelog0233NoteFilter", "changelog0233NoteStyle"] },
					{ title: "changelog0233GroupTodo", items: ["changelog0233TodoCopy"] },
				] },
				{ version: "v0.23.2", date: "2026-12-10", groups: [
					{ title: "changelog0232GroupSession", items: ["changelog0232FailedSession", "changelog0232RenameHide"] },
					{ title: "changelog0232GroupSubagents", items: ["changelog0232FailedLabel", "changelog0232History"] },
					{ title: "changelog0232GroupSubagentMention", items: ["changelog0232SubagentMention"] },
					{ title: "changelog0232GroupOutputs", items: ["changelog0232EmptyHide"] },
					{ title: "changelog0232GroupPluginsPopup", items: ["changelog0232PluginsPopup", "changelog0232PluginsPagedDisabled"] },
					{ title: "changelog0232GroupMcp", items: ["changelog0232McpPaged"] },
					{ title: "changelog0232GroupLook", items: ["changelog0232IconSparkle", "changelog0232NoSelect"] },
				] },
				{ version: "v0.23.1", date: "2026-12-10", groups: [
					{ title: "changelog0231GroupPlan", items: ["changelog0231PlanActions"] },
					{ title: "changelog0231GroupOutputs", items: ["changelog0231ForkInherit"] },
					{ title: "changelog0231GroupPlugins", items: ["changelog0231PluginsPaged"] },
					{ title: "changelog0231GroupWeb", items: ["changelog0231WebDetail", "changelog0231WebOutputs"] },
				] },
				{ version: "v0.23.0", date: "2026-12-09", groups: [
					{ title: "changelog0230GroupOutputs", items: ["changelog0230ManualAdd", "changelog0230Setting", "changelog0230Path", "changelog0230Error", "changelog0230Outside", "changelog0230ManualLimit", "changelog0230NoFormat", "changelog0230Instant", "changelog0230Empty", "changelog0230Remove", "changelog0230HideScope", "changelog0230GitAdd"] },
					{ title: "changelog0230GroupContext", items: ["changelog0230Percent"] },
					{ title: "changelog0230GroupCompat", items: ["changelog0230Archives"] },
					{ title: "changelog0230GroupPlugins", items: ["changelog0230PluginModule", "changelog0230PluginIcon", "changelog0230PluginOrder", "changelog0230PluginToggle", "changelog0230PluginOpen", "changelog0230PluginSelf", "changelog0230PluginCheck", "changelog0230PluginTag", "changelog0230PluginRefresh", "changelog0230PluginScope"] },
					{ title: "changelog0230GroupPlan", items: ["changelog0230PlanNoDelete"] },
				] },
			];

			/**
			 * v0.21.0：更新日志页最多展示最新 CHANGELOG_MAX_VERSIONS 个版本。
			 * 数据源按约定只保留最新 20 条；渲染前再截取一次，避免未来漏删时把历史全量塞进页面。
			 * @param entries 版本记录（已按最新在前排列）。
			 * @returns 最多 20 条的新数组。
			 */
