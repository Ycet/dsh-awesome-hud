			const CHANGELOG_ENTRIES = [
				{ version: "v0.29.0", date: "2027-01-02", groups: [
					{ title: "changelogGroupFeature", items: ["changelog0281CommitAiModel", "changelog0290CommitAiDraft", "changelog0290BranchRename", "changelog0281BranchMore", "changelog0290GraphCherryPick", "changelog0290GraphRevert", "changelog0290GraphBranchButton", "changelog0290MergeConflict", "changelog0290HandoffGuidance"] },
					{ title: "changelogGroupExperience", items: ["changelog0281BranchMenu", "changelog0281GraphHover", "changelog0281CommitAiCancel", "changelog0290HandoffListSort"] },
					{ title: "changelogGroupUi", items: ["changelog0290ModelLabel", "changelog0290PromptCustomBadge"] },
					{ title: "changelogGroupChange", items: ["changelog0290CommitPromptMove", "changelog0281CommitPromptConventional", "changelog0281CommitMergeMenu", "changelog0290BranchSwitch"] },
					{ title: "changelogGroupFix", items: ["changelog0281LocaleSwitch", "changelog0281GitLabels", "changelog0290InputOutsideClose", "changelog0290PluginBadge", "changelog0290ToastTopLayer"] },
				] },
				{ version: "v0.28.0", date: "2027-01-01", groups: [
					{ title: "changelogGroupFeature", items: ["changelog0280MergeBranch", "changelog0280WorktreeMerge", "changelog0280CommitMenu", "changelog0280SidechatModule", "changelog0280SidechatHover", "changelog0280NoteHover"] },
					{ title: "changelogGroupExperience", items: ["changelog0280GitHeader", "changelog0280Worktree", "changelog0280MergeSafety", "changelog0280GraphFastOpen"] },
					{ title: "changelogGroupUi", items: ["changelog0280GroupCount", "changelog0280GraphUi", "changelog0280CommitLabels", "changelog0280GraphCheckoutStyle", "changelog0280HoverLayout", "changelog0280DialogTopbar", "changelog0280GitBranchCard", "changelog0280BranchGroupLabel"] },
					{ title: "changelogGroupChange", items: ["changelog0280RemoveMergeCommit"] },
					{ title: "changelogGroupFix", items: ["changelog0280Detached", "changelog0280StickyOverlap"] },
				] },
				{ version: "v0.27.11", date: "2026-12-31", groups: [
					{ title: "changelogGroupFeature", items: ["changelog02711Prompts"] },
					{ title: "changelogGroupExperience", items: ["changelog02711OutputsRemove", "changelog02711Todo", "changelog02711WorktreeHover"] },
					{ title: "changelogGroupUi", items: ["changelog02711BranchGroups", "changelog02711WorktreeTitle"] },
					{ title: "changelogGroupFix", items: ["changelog02711WorktreeGit"] },
				] },
				{ version: "v0.27.10", date: "2026-12-30", groups: [
					{ title: "changelogGroupFeature", items: ["changelog02710ReadHandoff", "changelog02710Draft"] },
					{ title: "changelogGroupUi", items: ["changelog02710Blank", "changelog02710Menu"] },
				] },
				{ version: "v0.27.9", date: "2026-12-30", groups: [
					{ title: "changelogGroupUi", items: ["changelog0279SessionIcon", "changelog0279TeamIcon", "changelog0279Preset"] },
					{ title: "changelogGroupFix", items: ["changelog0279EnglishImageRef", "changelog0279RefRestore"] },
				] },
				{ version: "v0.27.8", date: "2026-12-30", groups: [
					{ title: "changelogGroupExperience", items: ["changelog0278Activity"] },
					{ title: "changelogGroupFix", items: ["changelog0278ArchiveSettings"] },
				] },
				{ version: "v0.27.7", date: "2026-12-29", groups: [
					{ title: "changelogGroupFeature", items: ["changelog0277Activity", "changelog0277NoteDrop", "changelog0277OutputPreview"] },
					{ title: "changelogGroupExperience", items: ["changelog0277SelfUpdate", "changelog0277HandoffName"] },
					{ title: "changelogGroupFix", items: ["changelog0277SilentHandoff", "changelog0277PtcPlans"] },
				] },
				{ version: "v0.27.6", date: "2026-12-29", groups: [
					{ title: "changelogGroupExperience", items: ["changelog0276Agent", "changelog0276Follow", "changelog0276GraphTime"] },
					{ title: "changelogGroupFix", items: ["changelog0276Office", "changelog0276Update", "changelog0276Switch", "changelog0276Exit", "changelog0276Commit", "changelog0276BranchCancel"] },
				] },
				{ version: "v0.27.5", date: "2026-12-27", groups: [
					{ title: "changelogGroupFeature", items: ["changelog0275Folders", "changelog0275Edit", "changelog0275ManualRef"] },
					{ title: "changelogGroupExperience", items: ["changelog0275Paths"] },
					{ title: "changelogGroupFix", items: ["changelog0275Copy", "changelog0275Clear"] },
				] },
				{ version: "v0.27.4", date: "2026-12-26", groups: [
					{ title: "changelogGroupFix", items: ["changelog0274McpDetail", "changelog0274WorkspaceGit", "changelog0274WorkspaceMenu", "changelog0274WorkspaceHistory", "changelog0274WorkspaceNotes"] },
				] },
				{ version: "v0.27.3", date: "2026-12-26", groups: [
					{ title: "changelogGroupExperience", items: ["changelog0273FoldedTipActivity", "changelog0273PointerTooltip"] },
					{ title: "changelogGroupFix", items: ["changelog0273TooltipClip", "changelog0273Reset", "changelog0273Revert", "changelog0273Batch", "changelog0273Ignore", "changelog0273Activity"] },
				] },
				{ version: "v0.27.2", date: "2026-12-24", groups: [
					{ title: "changelogGroupUi", items: ["changelog0272DialogEmpty"] },
				] },
				{ version: "v0.27.1", date: "2026-12-23", groups: [
					{ title: "changelogGroupFix", items: ["changelog0271WindowsFileActions"] },
				] },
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
			];

			/**
			 * v0.21.0：更新日志页最多展示最新 CHANGELOG_MAX_VERSIONS 个版本。
			 * 数据源按约定只保留最新 20 条；渲染前再截取一次，避免未来漏删时把历史全量塞进页面。
			 * @param entries 版本记录（已按最新在前排列）。
			 * @returns 最多 20 条的新数组。
			 */
