				tag.textContent = `${css}.hud-breakdown{justify-content:flex-start;white-space:nowrap}.hud-breakdown-item{min-width:0;overflow:hidden;text-overflow:ellipsis}.hud-breakdown-sep{flex:none;color:var(--dsw-alias-label-tertiary)}.hud-git-ref[data-kind=branch]{color:#111827;background:#e5e7eb;border-color:#d1d5db}.hud-git-ref[data-kind=branch][data-current=true]{color:#fff;background:var(--dsw-alias-state-business-primary);border-color:transparent}.hud-git-graph-menu{width:238px}.hud-git-menu-reset-confirm,.hud-git-menu-merge-confirm{display:flex;align-items:center;gap:5px;padding:1px 0}.hud-git-menu-confirm,.hud-git-menu-cancel{flex:1 1 0;border:0;border-radius:6px;padding:3px 7px;font-size:12px;line-height:17px;cursor:pointer}.hud-git-menu-confirm{background:var(--dsw-alias-state-error-primary);color:#fff}.hud-git-menu-confirm:hover:not(:disabled){filter:brightness(1.06)}.hud-git-menu-cancel{background:#e5e7eb;color:#111827}.hud-git-menu-cancel:hover:not(:disabled){background:#d1d5db}.hud-git-menu-confirm:disabled,.hud-git-menu-cancel:disabled{opacity:.55;cursor:not-allowed}.hud-commit-input{min-height:76px;resize:vertical;font-family:inherit}.hud-plugin-chips{display:flex;flex-wrap:wrap;align-items:center;gap:4px;min-width:0;max-width:100%}.hud-plugin-popup-card{width:min(520px,calc(100vw - 40px))}.hud-git-files-row [data-row-part=trailing]{pointer-events:none}.hud-git-files-row-fallback .hud-git-files-row{display:flex;align-items:center;gap:8px;position:relative;min-height:28px;padding:0 6px;border-radius:var(--dsw-radius-sm,6px);font:var(--dsw-font-xs-13,inherit)}.hud-git-files-row-fallback [data-row-part=body]{display:flex;align-items:center;flex:1 1 auto;min-width:0;gap:8px;padding:0;border:0;background:transparent;color:inherit;font:inherit;cursor:pointer;text-align:start}.hud-git-files-row-fallback [data-row-part=body]::after{content:'';position:absolute;inset:0;border-radius:inherit}.hud-git-files-row-fallback [data-row-part=icon]{display:inline-flex;flex:none}.hud-git-files-row-fallback [data-row-part=content]{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.hud-git-files-row-fallback .hud-git-files-row:hover{background:var(--dsw-alias-interactive-bg-hover)}.hud-git-files-row-fallback .hud-git-files-row:focus-within{outline:2px solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:-2px}.hud-plugin-popup-body{overflow-y:auto;overscroll-behavior:contain;max-height:min(60vh,560px);--dsh-scrollbar-thumb:var(--dsw-alias-scrollbar-bg-l2);--dsh-scrollbar-thumb-hover:var(--dsw-alias-scrollbar-hover-l2)}`;
				// 官方浮窗与侧栏的文件列表共用滚动区，保留文件行和目录行的完整高度。
				tag.textContent += `
.hud-setting-row[data-control-flow=wrap]{flex-wrap:wrap;row-gap:6px}
.hud-setting-row[data-control-flow=wrap] .hud-setting-text{flex-basis:150px}
.hud-setting-row[data-control-flow=wrap] .hud-setting-control{min-width:0;max-width:100%}
/* v0.26.1：变更文件浮窗 / 侧栏专用审阅面板。表面色只跟随宿主主题变量：浮窗用 layer-2，停靠侧栏用 base。 */
.hud-git-review{--hud-git-panel-code:var(--ds-font-family-code,ui-monospace,'SF Mono','JetBrains Mono','Fira Code',Consolas,'Liberation Mono',Menlo,Courier,'PingFang SC','Microsoft YaHei');--hud-git-rail-changes:color-mix(in srgb,var(--dsw-alias-label-primary) 24%,transparent);--hud-git-row-hover:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,var(--hud-git-panel-bg));font-size:13px;line-height:20px;color:var(--dsw-alias-label-primary)}
.hud-git-files-panel{--hud-git-panel-bg:var(--dsw-alias-bg-layer-2,var(--dsw-alias-bg-layer-1));flex:1 1 auto;min-width:0;min-height:0;overflow:hidden;display:flex;flex-direction:column}
.hud-git-files-inline{--hud-git-panel-bg:var(--hud-surface-bg);display:flex;flex-direction:column;min-width:0}
.hud-git-files-overview{display:flex;flex-direction:column;gap:8px;min-width:0}
[data-dockkit-host="dock"] .hud-git-files-panel{--hud-git-panel-bg:var(--dsw-alias-bg-base)}
.hud-git-files-head{flex:none;display:flex;flex-direction:column;gap:9px;padding:12px 16px 13px;border-bottom:.5px solid var(--dsw-alias-border-l3)}
.hud-git-files-headline{display:flex;align-items:center;gap:10px;min-width:0;min-height:24px}
.hud-git-files-branch{display:inline-flex;align-items:center;gap:5px;min-width:0;height:24px;color:var(--dsw-alias-label-primary)}
.hud-git-files-branch .hud-icon{color:var(--dsw-alias-label-secondary)}
.hud-git-files-branch-name{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-family:var(--hud-git-panel-code);font-size:12px;line-height:18px;font-weight:500;letter-spacing:-.01em}
.hud-git-files-head-actions{display:inline-flex;align-items:center;gap:8px;min-width:0;margin-left:auto;flex:none}
.hud-git-files-total{font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary);white-space:nowrap;font-variant-numeric:tabular-nums}
.hud-git-files-clean{display:inline-flex;align-items:center;gap:5px;font-size:12px;line-height:18px;color:var(--dsw-alias-state-success-primary);white-space:nowrap}
.hud-git-files-clean::before{content:"";flex:none;width:6px;height:6px;border-radius:50%;background:currentColor}
.hud-git-files-refresh{flex:none;width:26px;height:26px;margin:-4px -6px -4px 0;padding:0;border:0;border-radius:7px;background:transparent;color:var(--dsw-alias-label-secondary);display:inline-flex;align-items:center;justify-content:center;cursor:pointer}
.hud-git-files-refresh .hud-icon{color:inherit}
.hud-git-files-refresh:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.hud-git-files-refresh:disabled{cursor:not-allowed;opacity:.5}
.hud-git-files-refresh[data-busy=true] .hud-icon{animation:hud-git-files-spin .9s linear infinite}
.hud-git-files-rail{display:flex;gap:3px;width:100%;height:4px;border-radius:999px;overflow:hidden;background:color-mix(in srgb,var(--dsw-alias-label-primary) 7%,transparent)}
.hud-git-files-rail-seg{flex:1 1 0;min-width:4px;border-radius:999px}
.hud-git-files-rail-seg[data-kind=staged]{background:var(--dsw-alias-state-business-primary)}
.hud-git-files-rail-seg[data-kind=changes]{background:var(--hud-git-rail-changes)}
.hud-git-files-legend{display:flex;align-items:center;flex-wrap:wrap;gap:3px 12px;min-width:0;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary)}
.hud-git-files-legend-item{display:inline-flex;align-items:center;gap:5px;min-width:0;white-space:nowrap}
.hud-git-files-legend-item::before{content:"";flex:none;width:6px;height:6px;border-radius:50%;background:var(--hud-git-rail-changes)}
.hud-git-files-legend-item[data-kind=staged]::before{background:var(--dsw-alias-state-business-primary)}
.hud-git-files-legend-item strong{font-weight:600;color:var(--dsw-alias-label-primary);font-variant-numeric:tabular-nums}
.hud-git-files-legend-item[data-zero=true],.hud-git-files-legend-item[data-zero=true] strong{color:var(--dsw-alias-label-tertiary);font-weight:500}
.hud-git-files-balance{display:inline-flex;align-items:baseline;gap:6px;margin-left:auto;font-family:var(--hud-git-panel-code);font-size:11.5px;line-height:16px;font-variant-numeric:tabular-nums;white-space:nowrap}
.hud-git-files-scroll{flex:1 1 auto;display:flex;flex-direction:column;min-width:0;min-height:0;overflow:auto;overscroll-behavior:contain;padding:6px 8px 18px;--dsh-scrollbar-thumb:var(--dsw-alias-scrollbar-bg-l2);--dsh-scrollbar-thumb-hover:var(--dsw-alias-scrollbar-hover-l2)}
.hud-git-files-scroll > :is(.hud-git-file-row,.hud-git-dir-row){flex-shrink:0}
.hud-git-review .hud-git-group{display:flex;align-items:center;gap:6px;min-height:28px;padding:12px 8px 4px;font-size:12px;line-height:18px;font-weight:600;color:var(--dsw-alias-label-secondary)}
.hud-git-review .hud-git-group:first-child{padding-top:4px}
.hud-git-review .hud-git-files-divider{flex:none;height:1px;margin:10px 8px 0;border-radius:999px;background:var(--dsw-alias-border-l3)}
.hud-git-review .hud-git-files-divider + .hud-git-group{padding-top:8px}
.hud-git-review .hud-git-group-count{display:inline-flex;align-items:center;justify-content:center;min-width:20px;height:18px;padding:0 6px;border-radius:999px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,transparent);font-size:11px;line-height:18px;font-weight:500;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}
.hud-git-review .hud-git-group-btn{width:auto;height:24px;margin-left:auto;padding:0 6px;gap:3px;border-radius:6px;font-size:11.5px;line-height:18px;font-weight:500;color:var(--dsw-alias-label-secondary)}
.hud-git-review .hud-git-group-btn .hud-icon{color:inherit}
.hud-git-review .hud-git-group-btn:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.hud-git-review .hud-git-group-btn:disabled{opacity:.45;cursor:not-allowed}
.hud-git-review .hud-git-group-btn-label{white-space:nowrap}
.hud-git-review .hud-git-file-row{border-radius:8px}
.hud-git-review .hud-git-file-row:hover,.hud-git-review .hud-git-file-row:has(:focus-visible),.hud-git-review .hud-git-dir-row:hover,.hud-git-review .hud-git-dir-row:has(:focus-visible){background:var(--hud-git-row-hover)}
.hud-git-review .hud-git-file-btn{min-height:34px;padding:5px 8px;gap:8px;border-radius:8px;font-size:13px;line-height:20px}
.hud-git-review .hud-git-file-btn:hover{background:transparent}
.hud-git-files-panel .hud-file-status{width:20px;min-width:20px;height:20px;padding:0;border-radius:6px;font-size:10.5px;line-height:18px}
.hud-git-files-panel .hud-change-name{max-width:52%}
.hud-git-files-panel .hud-change-dir{padding-right:10px;font-size:12px;line-height:18px}
.hud-git-files-panel .hud-file-diff{display:inline-flex;align-items:baseline;justify-content:flex-end;gap:6px;min-width:0;font-size:11.5px;line-height:18px}
.hud-git-files-panel .hud-diff-add,.hud-git-files-panel .hud-diff-del{display:inline-block;min-width:4.2ch;text-align:right}
.hud-git-files-panel .hud-diff-add{color:var(--dsw-alias-state-success-primary)}
.hud-git-files-panel .hud-diff-del{color:var(--dsw-alias-state-error-primary)}
.hud-git-review .hud-git-file-actions,.hud-git-review .hud-git-folder-actions{right:2px;gap:1px;padding-left:22px;padding-right:2px;border-radius:0 8px 8px 0;background:linear-gradient(90deg,transparent 0,var(--hud-git-row-hover) 22px)}
.hud-git-review .hud-git-file-action{width:26px;height:26px;border-radius:7px}
.hud-git-review .hud-git-dir-row{height:32px;border-radius:8px}
.hud-git-review .hud-git-dir-btn{min-height:32px;padding:5px 8px;gap:4px;border-radius:8px;font-size:13px;line-height:20px}
.hud-git-review .hud-git-tree-caret{color:var(--dsw-alias-label-tertiary)}
.hud-git-review .hud-git-dir-name{color:var(--dsw-alias-label-secondary);font-weight:500}
@media(hover:none){.hud-git-review .hud-git-file-actions,.hud-git-review .hud-git-folder-actions{background:linear-gradient(90deg,transparent 0,var(--hud-git-panel-bg) 22px)}}
.hud-git-files-state{flex:1 1 auto;min-width:0;min-height:0;overflow:auto;overscroll-behavior:contain;display:flex;padding:24px 22px;--dsh-scrollbar-thumb:var(--dsw-alias-scrollbar-bg-l2);--dsh-scrollbar-thumb-hover:var(--dsw-alias-scrollbar-hover-l2)}
.hud-git-files-state-inner{display:flex;flex-direction:column;align-items:center;gap:6px;margin:auto;max-width:100%;text-align:center}
.hud-git-files-art{position:relative;width:72px;height:72px;margin-bottom:8px;display:flex;align-items:center;justify-content:center}
.hud-git-files-art-ring{display:inline-flex;align-items:center;justify-content:center;width:56px;height:56px;border-radius:50%;background:color-mix(in srgb,var(--dsw-alias-state-business-primary) 10%,transparent);color:var(--dsw-alias-state-business-primary)}
.hud-git-files-art-ring .hud-icon{color:inherit}
.hud-git-files-art-ring .hud-icon[data-size="24"] svg{width:24px!important;height:24px!important}
.hud-git-files-art-badge{position:absolute;right:6px;bottom:6px;display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;border-radius:50%;background:var(--dsw-alias-state-success-primary);color:var(--dsw-alias-label-primary-foreground);box-shadow:0 0 0 2px var(--hud-git-panel-bg)}
.hud-git-files-art-badge .hud-icon{color:inherit}
.hud-git-files-art-badge .hud-icon[data-size="12"] svg{width:12px!important;height:12px!important}
.hud-git-files-art[data-tone="danger"] .hud-git-files-art-ring{background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 10%,transparent);color:var(--dsw-alias-state-error-primary)}
.hud-git-files-art[data-tone="neutral"] .hud-git-files-art-ring{background:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,transparent);color:var(--dsw-alias-label-secondary)}
.hud-git-files-empty-title{font-size:14px;line-height:22px;font-weight:600;color:var(--dsw-alias-label-primary);overflow-wrap:anywhere}
.hud-git-files-empty-hint{max-width:290px;font-size:12.5px;line-height:19px;color:var(--dsw-alias-label-secondary);white-space:pre-line}
.hud-git-files-state[data-kind="loading"] .hud-git-files-state-inner{gap:10px;color:var(--dsw-alias-label-secondary);font-size:12.5px;line-height:19px}
.hud-git-files-spinner{width:20px;height:20px;border-radius:50%;border:2px solid color-mix(in srgb,var(--dsw-alias-label-primary) 12%,transparent);border-top-color:var(--dsw-alias-state-business-primary);animation:hud-git-files-spin .9s linear infinite}
.hud-git-files-error-detail{max-width:280px;font-size:12.5px;line-height:19px;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}
.hud-git-files-retry{margin-top:8px;display:inline-flex;align-items:center;gap:6px;height:30px;padding:0 12px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--hud-git-panel-bg);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;line-height:18px;font-weight:500;cursor:pointer}
.hud-git-files-retry .hud-icon{color:inherit}
.hud-git-files-retry:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}
.hud-git-files-retry:disabled{cursor:not-allowed;opacity:.5}
.hud-git-files-refresh:focus-visible,.hud-git-files-retry:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:-2px}
@keyframes hud-git-files-spin{to{transform:rotate(1turn)}}
@media(prefers-reduced-motion:reduce){.hud-git-files-refresh[data-busy=true] .hud-icon,.hud-git-files-spinner{animation:none}}
.hud-activity-list{gap:2px}
.hud-module-label{display:flex;align-items:center;gap:6px;flex:1 1 auto;min-width:0}
.hud-module-label>.hud-module-title{flex:0 1 auto}
.hud-module-head>.hud-module-fold{margin-inline-start:auto}
.hud-task-icon{align-items:center;justify-content:center}
.hud-activity-item{position:relative;min-width:0;border-radius:var(--dsw-radius-sm,6px)}
.hud-activity-item:hover,.hud-activity-item:has(:focus-visible){background:var(--dsw-alias-interactive-bg-hover)}
.hud-subagent-row,.hud-plan-row{display:flex;align-items:center;gap:8px;width:100%;min-height:28px;min-width:0;padding:4px 6px;box-sizing:border-box;border:0;border-radius:inherit;background:transparent;color:inherit;font:inherit;line-height:20px;text-align:start;cursor:pointer}
.hud-subagent-row:focus-visible,.hud-plan-row:focus-visible{outline:2px solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:-2px}
.hud-activity-label{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.hud-activity-status,.hud-activity-chevron{display:inline-grid;flex:none;place-items:center;width:16px;height:20px;color:var(--dsw-alias-label-tertiary)}
.hud-activity-status[data-status=done]{color:var(--dsw-alias-state-success-primary)}
.hud-activity-status[data-status=failed]{color:var(--dsw-alias-state-error-primary)}.hud-activity-status[data-status=attention]{color:var(--dsw-alias-state-warn-primary)}
.hud-activity-time{flex:none;color:var(--dsw-alias-label-tertiary);font-size:12px;font-variant-numeric:tabular-nums;white-space:nowrap}
.hud-activity-actions{position:absolute;inset-inline-end:2px;top:50%;transform:translateY(-50%);display:flex;opacity:0}
.hud-activity-item:not(:hover):not(:focus-within) .hud-activity-actions{pointer-events:none}
.hud-activity-item:hover .hud-activity-actions,.hud-activity-item:focus-within .hud-activity-actions{opacity:1}
.hud-activity-item:hover .hud-activity-chevron,.hud-activity-item:focus-within .hud-activity-chevron{visibility:hidden}
.hud-activity-spinner{width:12px;height:12px;border:1.25px solid var(--dsw-alias-border-l2);border-top-color:var(--dsw-alias-label-secondary);border-radius:50%;animation:hud-activity-spin 1s linear infinite}
@keyframes hud-activity-spin{to{transform:rotate(1turn)}}
@media(prefers-reduced-motion:reduce){.hud-activity-spinner{animation:none}}
`;
				tag.textContent += ".hud-btn-ai{background:var(--hud-surface-bg)}.hud-btn-ai:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent)}.hud-btn-danger,.hud-git-menu-confirm{border:1px solid var(--dsw-alias-state-error-primary);background:var(--hud-surface-bg);color:var(--dsw-alias-state-error-primary)}.hud-btn-danger:hover:not(:disabled),.hud-git-menu-confirm:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 10%,var(--hud-surface-bg));filter:none}.hud-btn-ai-confirm{border-color:var(--dsw-alias-state-error-primary);background:var(--hud-surface-bg);color:var(--dsw-alias-state-error-primary)}.hud-btn-ai-confirm:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 10%,var(--hud-surface-bg));filter:none}";
				tag.textContent += ".hud-git-menu-cancel{border:1px solid var(--dsw-alias-label-primary);background:var(--hud-surface-bg);color:var(--dsw-alias-label-primary)}.hud-git-menu-cancel:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,var(--hud-surface-bg))}.hud-git-menu-branch-create{display:flex;flex-direction:column;align-items:stretch;gap:4px;padding:1px 2px}.hud-git-menu-branch-create-row{display:flex;align-items:center;gap:4px;min-width:0}";
				// 入口按钮与官方边栏按钮共用 28px 无边框底座、15px 图标；仅保留悬停底色。
				tag.textContent += ".hud-btn{border:0;width:28px;height:28px;border-radius:28px;padding:6px;box-sizing:border-box;line-height:1}.hud-btn .hud-icon svg{width:15px!important;height:15px!important}";
				// v0.24.2：非「对话」标签页时按钮置灰禁用；禁用态用包裹层承载悬停说明（disabled 按钮不弹 title）。
				tag.textContent += ".hud-btn:disabled{cursor:not-allowed;opacity:.45}.hud-btn-wrap{display:inline-flex;align-items:center;gap:4px}";
				// Windows 窗口控件在 HTML 层之上，需让入口位于标题栏下方；鼠标操作不触发窗口拖动。
				tag.textContent += `.hud-btn-float{position:fixed;top:${HUD_FLOAT_INSET}px;z-index:2147482000;-webkit-app-region:no-drag}html[data-windows-titlebar] .hud-btn-float{top:calc(var(--dsh-frame-chrome-top,var(--dsh-windows-titlebar-height,40px)) + ${HUD_FLOAT_INSET}px)}html[data-windows-titlebar][data-fullscreen] .hud-btn-float{top:${HUD_FLOAT_INSET}px}`;
				// v0.18.1：工作区标题（可点击菜单 + 原位改名）、置顶图钉与菜单文案。
				tag.textContent += `.hud-workspace-name{box-sizing:border-box;flex:1 1 auto;min-width:0;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:left;border:0;appearance:none;-webkit-appearance:none;background:0 0;font:inherit;font-weight:600;font-size:13px;line-height:19px;color:var(--dsw-alias-label-primary);border-radius:6px;padding:2px 6px;margin:-2px -6px;cursor:pointer;transition:background .12s var(--ds-ease-in-out,ease)}.hud-workspace-name:hover:not(:disabled){background:0 0}.hud-workspace-name:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:1px}.hud-workspace-cube{flex:none;display:inline-flex;align-items:center;justify-content:center;width:16px;height:16px;color:var(--dsw-alias-label-primary);pointer-events:none}.hud-workspace-cube .hud-icon{color:inherit}.hud-workspace-edit-row{display:flex;align-items:center;gap:4px;flex:1 1 auto;min-width:0}.hud-workspace-edit-row>.hud-workspace-edit{margin:-2px 0}.hud-workspace-edit{box-sizing:border-box;flex:1 1 auto;min-width:0;max-width:100%;border:1px solid var(--dsw-alias-border-l2);border-radius:7px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 4%,transparent);color:var(--dsw-alias-label-primary);padding:2px 6px;font:inherit;font-weight:600;font-size:13px;line-height:19px;margin:-2px -6px}.hud-workspace-edit:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:-1px}.hud-workspace-edit::placeholder{color:var(--dsw-alias-label-tertiary)}.hud-pin-mark{flex:none;display:inline-flex;align-items:center;justify-content:center;width:12px;height:12px;margin-left:-2px}.hud-menu-label{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.hud-menu-app-icon{flex:none;width:14px;height:14px;border-radius:3px;display:block;object-fit:contain}`;
				// v0.18.5：设置弹窗顶部标签行与「使用说明」页（左目录 240px + 右分节卡片）。
				tag.textContent += `.hud-settings-head{flex:none;padding:0 14px;height:40px;align-items:stretch;box-sizing:border-box}.hud-settings-tabs{flex:1 1 auto;min-width:0;display:flex;align-items:stretch;gap:2px}.hud-settings-tab{display:inline-flex;align-items:center;gap:6px;padding:0 12px;border:0;border-bottom:2px solid transparent;background:0 0;color:var(--dsw-alias-label-secondary);font-family:inherit;font-size:13px;line-height:19px;font-weight:600;cursor:pointer;white-space:nowrap;transition:color .12s var(--ds-ease-in-out,ease),background .12s var(--ds-ease-in-out,ease)}.hud-settings-tab:hover{color:var(--dsw-alias-label-primary);background:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,transparent)}.hud-settings-tab[data-active=true]{color:var(--dsw-alias-label-primary);border-bottom-color:var(--dsw-alias-state-business-primary)}.hud-settings-tab:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:-2px}.hud-settings-head .hud-modal-close{align-self:center}.hud-settings-body{flex:1 1 auto;min-height:0;position:relative;display:flex;align-items:stretch}.hud-settings-panes[data-hidden=true]{visibility:hidden;pointer-events:none}.hud-settings-guide{position:absolute;inset:0;display:flex;align-items:stretch}.hud-settings-changelog{position:absolute;inset:0;display:flex;align-items:stretch}.hud-changelog-group{display:flex;flex-direction:column;gap:4px;min-width:0}.hud-changelog-group-title{font-size:12px;line-height:18px;font-weight:600;color:var(--dsw-alias-label-primary);overflow-wrap:anywhere}.hud-changelog-badge{flex:none;margin-left:8px;border-radius:999px;padding:0 8px;font-size:10.5px;line-height:17px;font-weight:600;color:var(--dsw-alias-state-business-primary);background:color-mix(in srgb,var(--dsw-alias-state-business-primary) 12%,transparent)}.hud-guide-toc{flex:none;width:240px;box-sizing:border-box;overflow-y:auto;overscroll-behavior:contain;padding:12px 10px 12px 14px;display:flex;flex-direction:column;gap:2px;border-right:1px solid color-mix(in srgb,var(--dsw-alias-label-primary) 9%,transparent);--dsh-scrollbar-thumb:var(--dsw-alias-scrollbar-bg-l2);--dsh-scrollbar-thumb-hover:var(--dsw-alias-scrollbar-hover-l2)}.hud-guide-toc-item{display:flex;align-items:center;width:100%;min-width:0;padding:6px 10px;border:0;border-radius:8px;background:0 0;color:var(--dsw-alias-label-secondary);font-family:inherit;font-size:12.5px;line-height:18px;text-align:left;cursor:pointer;transition:background .12s var(--ds-ease-in-out,ease),color .12s var(--ds-ease-in-out,ease)}.hud-guide-toc-item:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,transparent);color:var(--dsw-alias-label-primary)}.hud-guide-toc-item[data-active=true]{background:color-mix(in srgb,var(--dsw-alias-state-business-primary) 12%,transparent);color:var(--dsw-alias-label-primary);font-weight:600}.hud-guide-toc-item:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:-2px}.hud-guide-toc-label{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.hud-guide-content{flex:1 1 auto;min-width:0;overflow-y:auto;overscroll-behavior:contain;padding:12px 16px 14px;display:flex;flex-direction:column;gap:12px;--dsh-scrollbar-thumb:var(--dsw-alias-scrollbar-bg-l2);--dsh-scrollbar-thumb-hover:var(--dsw-alias-scrollbar-hover-l2)}.hud-guide-section{display:flex;flex-direction:column;gap:8px;scroll-margin-top:8px;padding:8px 12px 10px;border:1px solid color-mix(in srgb,var(--dsw-alias-label-primary) 12%,transparent);border-radius:10px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 3%,transparent)}.hud-guide-section-title{display:flex;align-items:center;margin:0;font-size:13px;line-height:19px;font-weight:600;color:var(--dsw-alias-label-primary)}.hud-guide-section-summary{margin:-2px 0 0;font-size:12.5px;line-height:19px;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}.hud-guide-group{display:flex;flex-direction:column;gap:3px;min-width:0}.hud-guide-group-title{margin:2px 0 0;font-size:11.5px;line-height:17px;font-weight:600;color:var(--dsw-alias-label-primary)}.hud-guide-item-name{font-weight:600;color:var(--dsw-alias-label-primary)}.hud-guide-item-text{color:var(--dsw-alias-label-secondary)}.hud-guide-link{color:var(--dsw-alias-state-business-primary);text-decoration:none;overflow-wrap:anywhere}.hud-guide-link:hover{text-decoration:underline}.hud-guide-list{margin:0;padding-left:18px;display:flex;flex-direction:column;gap:4px}.hud-guide-item{font-size:12.5px;line-height:19px;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}@media(max-height:640px){.hud-settings-head{height:36px}.hud-guide-toc{padding:8px 8px 8px 10px}.hud-guide-content{padding:8px 14px 10px;gap:8px}.hud-guide-section{padding:6px 10px 8px}}`;
				// v0.18.5：待办条目改为卡片式（与「HUD 设置」里的模块卡片同款）；编辑/删除按钮默认隐藏，悬浮或聚焦该行时出现。
				// v0.18.7：操作区改为绝对定位浮层，文字独占整行宽度；行底色抽成变量，浮层本体用同色实底、
				//           左侧用伪元素做 16px 渐隐（实底保证按钮区绝不透字），悬浮时不再挤压文字换行
				//           （此前的「隐藏时仍占位」会白白吃掉约 60px）。
				tag.textContent += `.hud-todo-list{gap:6px}.hud-todo-item{position:relative;padding:6px 8px;border:1px solid color-mix(in srgb,var(--dsw-alias-label-primary) 12%,transparent);border-radius:10px;--hud-todo-bg:color-mix(in srgb,var(--dsw-alias-label-primary) 3%,var(--hud-surface-bg));background:var(--hud-todo-bg);transition:transform .16s var(--ds-ease-in-out,ease),border-color .12s var(--ds-ease-in-out,ease),background .12s var(--ds-ease-in-out,ease)}.hud-todo-item:not([data-dragging=true]):hover{border-color:color-mix(in srgb,var(--dsw-alias-label-primary) 22%,transparent);--hud-todo-bg:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,var(--hud-surface-bg))}.hud-todo-actions{position:absolute;top:0;bottom:0;right:8px;display:inline-flex;align-items:center;gap:6px;background:var(--hud-todo-bg);opacity:0;visibility:hidden;transition:opacity .12s var(--ds-ease-in-out,ease)}.hud-todo-actions::before{content:'';position:absolute;top:0;bottom:0;right:100%;width:16px;pointer-events:none;background:linear-gradient(90deg,transparent 0,var(--hud-todo-bg) 16px)}.hud-todo-item:hover .hud-todo-actions,.hud-todo-item:has(:focus-visible) .hud-todo-actions{opacity:1;visibility:visible}.hud-todo-item[data-dragging=true] .hud-todo-actions{opacity:0;visibility:hidden}@media(hover:none){.hud-todo-text{padding-right:60px}.hud-todo-actions{opacity:1;visibility:visible}}`;
				// v0.18.6：待办拖动手柄的可拖动热区扩展到整行高度（多行文本也能在整列任意位置直接拖起）。
				tag.textContent += `.hud-todo-grip{align-self:stretch;height:auto;min-height:24px;margin:-6px 0;padding:6px 0}`;
				// v0.18.7：会话名称的悬浮/点击热区改为整行宽度（右侧状态胶囊与置顶图钉仍占位，高度不变）。
				//           工作区名称的基础规则本就是 flex:1 1 auto，这里一并写明，避免后续被改回按文字收缩。
				tag.textContent += `.hud-session-name{flex:1 1 auto}.hud-workspace-name{flex:1 1 auto}`;
				// v0.21.2：置顶模块——移出滚动容器，插在会话模块正下方；
				//           固定区 flex:none 不参与收缩（否则面板撑满时会被压缩、统计行被裁掉），
				//           限高 min(38vh, 300px) + 内部滚动兜住更长的模块与矮窗口。
				// v0.21.2：置顶区限高 40vh——与视口高度挂钩，窗口缩放自动跟着变；
				//           超出部分在固定区内部滚动，标题行照常吸附。
				tag.textContent += `.hud-panel-pin{flex:none;min-height:0;max-height:40vh;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:none;border-top:1px solid color-mix(in srgb,var(--dsw-alias-label-primary) 9%,transparent)}.hud-panel-pin::-webkit-scrollbar{width:0;height:0;display:none}`;
				// v0.19.0：便笺图片（缩略图横滑栏 / 悬浮移除 / 灯箱）。
				tag.textContent += `.hud-note-images{display:flex;gap:6px;overflow-x:auto;overflow-y:hidden;padding:2px 0 6px;scrollbar-width:none;overscroll-behavior-x:contain}.hud-note-images::-webkit-scrollbar{height:0;display:none}.hud-note-thumb{position:relative;flex:none;width:64px;height:64px;padding:0;border:1px solid var(--dsw-alias-border-l2);border-radius:10px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 5%,transparent);overflow:hidden;cursor:zoom-in}.hud-note-thumb img{display:block;width:100%;height:100%;object-fit:cover}.hud-note-thumb:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:1px}.hud-note-thumb-remove{position:absolute;top:2px;right:2px;width:18px;height:18px;display:inline-flex;align-items:center;justify-content:center;padding:0;border:0;border-radius:999px;background:rgba(0,0,0,.55);color:#fff;cursor:pointer;opacity:0;visibility:hidden;transition:opacity .12s var(--ds-ease-in-out,ease)}.hud-note-thumb:hover .hud-note-thumb-remove,.hud-note-thumb:has(:focus-visible) .hud-note-thumb-remove{opacity:1;visibility:visible}@media(hover:none){.hud-note-thumb-remove{opacity:1;visibility:visible}}.hud-note-thumb-remove .hud-icon{color:#fff}.hud-note-lightbox{position:fixed;inset:0;z-index:2147483007;background:rgba(0,0,0,.72);display:flex;align-items:center;justify-content:center;padding:24px;cursor:zoom-out}.hud-note-lightbox img{max-width:92vw;max-height:88vh;border-radius:10px;box-shadow:0 18px 50px rgba(0,0,0,.5)}.hud-note-lightbox-close{position:absolute;top:16px;right:16px;border:1px solid rgba(255,255,255,.5);background:rgba(0,0,0,.4);color:#fff;border-radius:999px;padding:4px 12px;font-size:12px;line-height:18px;cursor:pointer}`;
				// v0.20.0：「HUD 面板样式 → 边栏样式」——不再用圆角卡片与页面区分：
				//   面板透明、无圆角、无外描边，通高贴边；仅在朝向会话正文的一侧画 1px 官方边框色分隔线；
				//   面板内部各模块之间的分隔线改为左右各缩进 14px 的浅色细线（模块内容与样式不变）。
				// v0.20.0：Git commit 弹窗内的「AI 生成提示词」区域（可折叠、可编辑、可恢复默认）。
				tag.textContent += `.hud-commit-modal-body{overflow-y:auto;overscroll-behavior:contain}.hud-commit-prompt{display:flex;flex-direction:column;gap:6px;box-sizing:border-box;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;padding:6px 8px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 3%,transparent)}.hud-commit-prompt-head{display:flex;align-items:center;gap:6px;width:100%;min-width:0;border:0;background:0 0;padding:2px 0;color:var(--dsw-alias-label-primary);font:inherit;font-size:12.5px;line-height:18px;cursor:pointer;text-align:left}.hud-commit-prompt-title{flex:none;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.hud-commit-prompt-badge{flex:none;border-radius:999px;padding:0 7px;font-size:10.5px;line-height:16px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent);color:var(--dsw-alias-label-secondary)}.hud-commit-prompt-chevron{margin-left:auto;flex:none;color:var(--dsw-alias-label-secondary);transition:transform .15s var(--ds-ease-in-out,ease)}.hud-commit-prompt[data-open=true] .hud-commit-prompt-chevron{transform:rotate(180deg)}.hud-commit-prompt-body{display:flex;flex-direction:column;gap:5px}.hud-commit-prompt-hint{font-size:11px;line-height:16px;color:var(--dsw-alias-label-secondary)}.hud-commit-prompt-placeholders{font-size:10.5px;line-height:15px;color:var(--dsw-alias-label-tertiary);overflow-wrap:anywhere}.hud-commit-prompt-input{width:100%;box-sizing:border-box;min-height:110px;max-height:200px;resize:vertical;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--hud-surface-bg);color:var(--dsw-alias-label-primary);padding:7px 9px;font-family:inherit;font-size:12px;line-height:18px}.hud-commit-prompt-input:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:-1px}.hud-commit-prompt-actions{display:flex;align-items:center;justify-content:flex-end;gap:6px;flex-wrap:wrap}.hud-commit-prompt-note{flex:1 1 auto;min-width:0;font-size:11px;line-height:16px;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}.hud-commit-prompt-note[data-kind=error]{color:var(--dsw-alias-state-error-primary)}.hud-commit-prompt-note[data-kind=warn]{color:var(--dsw-alias-state-warn-primary)}`;
				// v0.20.0：便笺多便笺列表视图 / 编辑视图 / 数字步进器样式。
				// 隐藏时仅禁用鼠标命中，避免 Tab 从标题切到操作按钮时焦点丢失。
				tag.textContent += `.hud-note-list-view{display:flex;flex-direction:column;gap:6px}.hud-note-list{display:flex;flex-direction:column;gap:6px}.hud-note-list[data-settling=true] .hud-note-bar{transition:none}.hud-note-bar{position:relative;display:flex;align-items:center;gap:6px;box-sizing:border-box;min-height:34px;padding:4px 8px;border:1px solid color-mix(in srgb,var(--dsw-alias-label-primary) 12%,transparent);border-radius:10px;--hud-note-bar-bg:color-mix(in srgb,var(--dsw-alias-label-primary) 3%,var(--hud-surface-bg));background:var(--hud-note-bar-bg);transition:transform .16s var(--ds-ease-in-out,ease),border-color .12s var(--ds-ease-in-out,ease)}.hud-note-bar:hover{border-color:color-mix(in srgb,var(--dsw-alias-label-primary) 22%,transparent);--hud-note-bar-bg:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,var(--hud-surface-bg))}.hud-note-bar[data-dragging=true]{opacity:.55;position:relative;z-index:2;border-style:dashed;border-color:color-mix(in srgb,var(--dsw-alias-state-business-primary) 55%,transparent);box-shadow:0 6px 18px rgba(0,0,0,.25)}.hud-note-grip{flex:none;width:18px;height:22px;border:0;border-radius:6px;background:0 0;color:var(--dsw-alias-label-tertiary);cursor:grab;display:inline-flex;align-items:center;justify-content:center;padding:0}.hud-note-grip:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent);color:var(--dsw-alias-label-secondary)}.hud-note-grip:active{cursor:grabbing}.hud-note-bar-title{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13px;line-height:19px;color:var(--dsw-alias-label-primary);cursor:pointer}.hud-note-bar[data-confirming=true] .hud-note-bar-actions{opacity:1;pointer-events:auto}.hud-note-bar-actions{position:absolute;top:0;bottom:0;right:6px;display:inline-flex;align-items:center;gap:2px;background:var(--hud-note-bar-bg);opacity:0;pointer-events:none;transition:opacity .12s var(--ds-ease-in-out,ease)}.hud-note-bar-actions::before{content:'';position:absolute;top:0;bottom:0;right:100%;width:16px;pointer-events:none;background:linear-gradient(90deg,transparent 0,var(--hud-note-bar-bg) 16px)}.hud-note-bar:hover .hud-note-bar-actions,.hud-note-bar:has(:focus-visible) .hud-note-bar-actions{opacity:1;pointer-events:auto}.hud-note-bar[data-dragging=true] .hud-note-bar-actions{opacity:0;visibility:hidden}.hud-note-empty{padding:10px 2px;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px}.hud-note-list-actions{display:flex;gap:6px;min-width:0}.hud-note-list-actions .hud-btn-small{flex:1 1 0;min-width:0;justify-content:center}.hud-note-delete-all{width:100%;box-sizing:border-box;justify-content:center}.hud-note-editor{display:flex;flex-direction:column;gap:6px}.hud-note-editor-head{display:flex;align-items:center;gap:6px;min-width:0}.hud-note-back{flex:none;width:24px;height:24px;border:1px solid transparent;border-radius:6px;background:0 0;color:var(--dsw-alias-label-secondary);cursor:pointer;display:inline-flex;align-items:center;justify-content:center;padding:0;font-size:11px;line-height:18px}.hud-note-back:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent);color:var(--dsw-alias-label-primary)}.hud-note-back:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:1px}.hud-note-title-input{box-sizing:border-box;flex:1 1 auto;min-width:0;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 4%,transparent);color:var(--dsw-alias-label-primary);padding:4px 9px;font:inherit;font-weight:500;font-size:13px;line-height:19px}.hud-note-title-input:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:-1px}.hud-note-title-input::placeholder{color:var(--dsw-alias-label-tertiary)}.hud-note-thumb{cursor:grab;touch-action:none;transition:transform .16s var(--ds-ease-in-out,ease)}.hud-note-thumb:active{cursor:grabbing}.hud-note-thumb[data-dragging=true]{z-index:2;box-shadow:0 6px 18px rgba(0,0,0,.28);opacity:.85}.hud-note-images[data-settling=true] .hud-note-thumb{transition:none}@media(hover:none){.hud-note-bar-title{padding-right:92px}.hud-note-bar-actions{opacity:1;pointer-events:auto}}.hud-number-stepper{display:inline-flex;align-items:center;gap:2px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 4%,transparent);padding:1px;box-sizing:border-box}.hud-number-step{flex:none;width:22px;height:22px;border:0;border-radius:6px;background:0 0;color:var(--dsw-alias-label-primary);cursor:pointer;display:inline-flex;align-items:center;justify-content:center;padding:0;font-size:13px;line-height:1}.hud-number-step:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-label-primary) 10%,transparent)}.hud-number-step:disabled{opacity:.4;cursor:not-allowed}.hud-number-input{width:34px;border:0;background:0 0;color:var(--dsw-alias-label-primary);text-align:center;font:inherit;font-size:12.5px;line-height:18px;padding:0;-moz-appearance:textfield}.hud-number-input:focus-visible{outline:none}.hud-number-input::-webkit-outer-spin-button,.hud-number-input::-webkit-inner-spin-button{-webkit-appearance:none;margin:0}@media(prefers-reduced-motion:reduce){.hud-note-bar,.hud-note-thumb,.hud-note-bar-actions{transition:none}}`;
				// v0.20.0：变更文件行改为「文件名 + 灰色相对目录」（与「产物」模块一致），保留状态徽章与加减行数。
				// v0.22.0：文件名与目录都可收缩省略，给右侧 +/- 留固定列，避免统计溢出到面板外。
				tag.textContent += `.hud-change-name{flex:0 1 auto;max-width:45%;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:500;color:var(--dsw-alias-label-primary)}.hud-change-dir{flex:1 1 0;min-width:0;padding-right:8px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:11.5px;line-height:18px;color:var(--dsw-alias-label-secondary)}`;
				// v0.20.0：「产物」文件行向右缩进（与模块标题文字对齐）；悬停提示复用 git 的 .hud-file-tip 样式。
				tag.textContent += `.hud-output-section .hud-output-row,.hud-output-section .hud-list-more{padding-left:24px}`;
				// v0.22.0：「产物」设置——块级设置行 + 监控文件格式标签输入框。
				tag.textContent += `.hud-setting-row[data-block=true]{flex-direction:column;align-items:stretch;gap:6px}.hud-setting-row[data-block=true] .hud-setting-control{flex:1 1 auto;display:block;width:100%;min-height:0}.hud-tag-input{display:flex;flex-direction:column;gap:6px;width:100%;min-width:0}.hud-tag-row{display:flex;gap:6px;align-items:center;min-width:0}.hud-tag-reset{flex:none;white-space:nowrap;margin-right:0;border:1px solid var(--dsw-alias-border-l2);background:0 0;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px;padding:3px 12px;border-radius:6px;cursor:pointer}.hud-tag-reset:hover{background:var(--dsw-alias-bg-layer,rgba(0,0,0,.04));color:var(--dsw-alias-label-primary)}.hud-tag-reset:disabled{opacity:.45;cursor:default}.hud-tag-list{display:flex;flex-wrap:wrap;gap:4px;min-width:0}.hud-tag{display:inline-flex;align-items:center;gap:2px;box-sizing:border-box;max-width:100%;padding:1px 2px 1px 8px;border:1px solid var(--dsw-alias-border-l2);border-radius:999px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 5%,transparent);color:var(--dsw-alias-label-primary);font-size:11.5px;line-height:18px}.hud-tag-remove{flex:none;width:16px;height:16px;border:0;border-radius:999px;background:0 0;color:var(--dsw-alias-label-secondary);cursor:pointer;display:inline-flex;align-items:center;justify-content:center;padding:0;font-size:12px;line-height:1}.hud-tag-remove:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 12%,transparent);color:var(--dsw-alias-label-primary)}.hud-tag-remove:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:1px}.hud-tag-field{box-sizing:border-box;flex:1 1 auto;min-width:0;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 4%,transparent);color:var(--dsw-alias-label-primary);padding:4px 9px;font:inherit;font-size:12.5px;line-height:18px}.hud-tag-field:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:-1px}`;

				// v0.23.0：「产物」模块手动添加文件——标题按钮、输入行与空态。
				tag.textContent += `.hud-module-add{flex:none;display:inline-flex;align-items:center;gap:5px;height:auto;padding:4px 12px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--hud-surface-bg);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;line-height:18px;cursor:pointer;transition:background .12s var(--ds-ease-in-out,ease)}.hud-module-add:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent)}.hud-module-add:disabled{opacity:.55;cursor:not-allowed}.hud-module-add:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:1px}.hud-output-add{display:flex;flex-direction:column;gap:6px;padding:8px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--hud-surface-bg)}.hud-output-add-field{box-sizing:border-box;width:100%;height:28px;padding:0 8px;border:1px solid var(--dsw-alias-border-l2);border-radius:7px;background:var(--hud-surface-bg);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;line-height:26px;outline:0}.hud-output-add-field:focus{border-color:var(--dsw-alias-state-business-primary)}.hud-output-add-field::placeholder{color:var(--dsw-alias-label-tertiary)}.hud-output-add-error{display:flex;align-items:flex-start;gap:5px;font-size:11px;line-height:15px;color:var(--dsw-alias-state-error-primary,#f25a5a);overflow-wrap:anywhere}.hud-output-add-error[data-code=outside]{padding:4px 7px;border-radius:6px;background:color-mix(in srgb,var(--dsw-alias-state-error-primary,#f25a5a) 10%,transparent)}.hud-output-add-error-dot{flex:none;width:6px;height:6px;margin-top:4px;border-radius:50%;background:var(--dsw-alias-state-error-primary,#f25a5a)}.hud-output-add-actions{display:flex;justify-content:flex-end;gap:6px}.hud-output-add-actions button{height:24px;padding:0 10px;border:1px solid var(--dsw-alias-border-l2);border-radius:6px;background:var(--hud-surface-bg);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;line-height:22px;cursor:pointer}.hud-output-add-actions button:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent)}.hud-output-add-actions button:disabled{opacity:.55;cursor:not-allowed}.hud-output-add-confirm{border-color:var(--dsw-alias-state-business-primary)!important;background:var(--dsw-alias-state-business-primary)!important;color:#fff!important}.hud-output-add-confirm:hover:not(:disabled){filter:brightness(1.06)}.hud-output-empty{padding:2px 0 0;font-size:12px;line-height:17px;color:var(--dsw-alias-label-tertiary)}.hud-output-item[data-confirming=true] .hud-output-actions{opacity:1;visibility:visible}`;
				// v0.22.0：便笺图片预览操作栏与缩放、Git 分支删除、变更行 +/- 右对齐。
				// 仅在删除确认时保留普通焦点，避免取消后复用按钮的鼠标焦点使删除图标常驻。
				tag.textContent += `.hud-note-lightbox{overflow:hidden}.hud-note-lightbox-frame{position:relative;display:flex;align-items:center;justify-content:center;width:100%;height:100%;overflow:hidden;touch-action:none}.hud-note-lightbox img{max-width:92vw;max-height:88vh;border-radius:10px;cursor:grab;user-select:none;transform-origin:center center;will-change:transform}.hud-note-lightbox-frame[data-dragging=true],.hud-note-lightbox-frame[data-dragging=true] img{cursor:grabbing}.hud-note-lightbox-bar{position:absolute;left:50%;bottom:20px;transform:translateX(-50%);display:flex;align-items:center;gap:2px;padding:3px 6px;border-radius:999px;background:rgba(0,0,0,.55);border:1px solid rgba(255,255,255,.18);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);z-index:2}.hud-note-zoom-btn{flex:none;min-width:28px;height:28px;padding:0 6px;border:0;border-radius:999px;background:transparent;color:#fff;font:inherit;font-size:15px;line-height:28px;cursor:pointer;display:inline-flex;align-items:center;justify-content:center}.hud-note-zoom-btn:hover{background:rgba(255,255,255,.16)}.hud-note-zoom-btn:disabled{opacity:.45;cursor:default}.hud-note-zoom-index{flex:none;min-width:44px;text-align:center;color:#fff;font-size:12px;line-height:28px;font-variant-numeric:tabular-nums}.hud-note-zoom-percent{min-width:56px;font-size:12px;font-variant-numeric:tabular-nums}.hud-git-file-row{max-width:100%;overflow:hidden}.hud-file-diff{flex:none;min-width:3.2em;text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}.hud-branch-item{position:relative;display:flex;align-items:center;width:100%;min-width:0;border-radius:7px}.hud-branch-item>.hud-git-menu-item{flex:1 1 auto;min-width:0}.hud-branch-actions{position:absolute;top:0;bottom:0;right:3px;display:flex;align-items:center;gap:2px;padding-left:14px;background:linear-gradient(90deg,transparent 0,var(--hud-surface-bg) 14px);opacity:0;pointer-events:none;transition:opacity .12s var(--ds-ease-in-out,ease)}.hud-branch-item:hover .hud-branch-actions,.hud-branch-item:has(:focus-visible) .hud-branch-actions,.hud-branch-actions[data-confirming=true]:focus-within{opacity:1;pointer-events:auto}@media(hover:none){.hud-branch-actions{opacity:1;pointer-events:auto}}.hud-branch-rename-btn,.hud-branch-delete{flex:none;width:22px;height:22px;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer;display:inline-flex;align-items:center;justify-content:center;padding:0}.hud-branch-rename-btn:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent);color:var(--dsw-alias-label-primary)}.hud-branch-delete:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent);color:var(--dsw-alias-state-error-primary)}`;
				tag.textContent += `.hud-panel[data-style=sidebar]{border:0;border-radius:0;background:transparent;max-height:none;box-shadow:none}.hud-panel[data-overlay=true]{border:0.5px solid var(--dsw-alias-border-l2);border-radius:14px;background:var(--hud-surface-bg,var(--dsw-static-neutral-bluish-00));box-shadow:var(--hud-panel-shadow)}.hud-panel[data-style=sidebar][data-overlay=true]{border:0;border-left:0.5px solid var(--dsw-alias-border-l2);border-radius:0;box-shadow:none}.hud-panel[data-style=sidebar][data-side=right]{border-left:1px solid var(--dsw-alias-border-l2)}.hud-panel[data-style=sidebar][data-side=left]{border-right:1px solid var(--dsw-alias-border-l2)}.hud-panel[data-style=sidebar] .hud-panel-body,.hud-panel[data-style=sidebar] .hud-panel-pin,.hud-panel[data-style=sidebar] .hud-panel-body>.hud-section{border-top:0;background-image:linear-gradient(to right,transparent 14px,color-mix(in srgb,var(--dsw-alias-label-primary) 9%,transparent) 14px,color-mix(in srgb,var(--dsw-alias-label-primary) 9%,transparent) calc(100% - 14px),transparent calc(100% - 14px));background-repeat:no-repeat;background-size:100% 1px;background-position:left top}.hud-panel[data-style=sidebar] .hud-panel-body>.hud-section:first-child{background-image:none}`;
				// HUD 下拉菜单与便笺浮窗样式。
				tag.textContent += `.hud-select{display:inline-flex;min-width:0;max-width:100%}.hud-select-trigger{box-sizing:border-box;display:inline-flex;align-items:center;gap:8px;height:30px;min-width:0;max-width:220px;padding:0 10px;border:0;border-radius:var(--dsw-radius-sm,8px);background:var(--dsw-alias-bg-module-platform,var(--hud-surface-bg));color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;line-height:20px;cursor:pointer;transition:background .12s var(--ds-ease-in-out,ease)}.hud-select-trigger:hover{background:var(--dsw-alias-interactive-bg-hover)}.hud-select-trigger:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:2px}.hud-select-label{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:left}.hud-select-chevron{flex:none;color:currentColor;opacity:.85}.hud-select-menu{position:fixed;z-index:2147483005;box-sizing:border-box;padding:4px;display:flex;flex-direction:column;gap:0;border:0;border-radius:var(--dsw-radius-lg,16px);background:var(--dsw-menu-surface-fill,var(--hud-surface-bg));-webkit-backdrop-filter:blur(40px) saturate(150%);backdrop-filter:blur(40px) saturate(150%);box-shadow:var(--dsw-elevation-prominent,0 10px 34px rgba(0,0,0,.22));max-height:calc(100vh - 16px);overflow-y:auto;overscroll-behavior:contain}.hud-select-item{display:flex;align-items:center;gap:6px;width:100%;min-height:34px;padding:6px 8px;border:0;border-radius:var(--dsw-radius-md,12px);background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;line-height:20px;text-align:left;cursor:pointer}.hud-select-item:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}.hud-select-item:focus-visible{background:var(--dsw-alias-interactive-bg-hover);outline:none}.hud-select-item:disabled{color:var(--dsw-alias-label-tertiary);cursor:not-allowed;opacity:.7}.hud-select-item-label{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.hud-select-check{flex:none;color:var(--dsw-alias-label-primary)}
/* 浅色主题用底色区分设置卡片、按钮和展开状态。 */
body:not([data-ds-dark-theme]) .hud-settings-modal .hud-select-trigger{background:#eeeeef}
body:not([data-ds-dark-theme]) .hud-settings-modal .hud-select-trigger:is(:hover,[aria-expanded=true]){background:#e3e3e5}
.hud-select-trigger .hud-select-chevron{transition:transform .16s var(--ds-ease-in-out,ease)}
.hud-select-trigger[aria-expanded=true] .hud-select-chevron{transform:rotate(180deg)}
@media(prefers-reduced-motion:reduce){.hud-select-trigger,.hud-select-trigger .hud-select-chevron{transition:none}}`;
				// v0.21.0：Git 悬浮操作、文件树、产物后缀标签与面板标题吸附。
				tag.textContent += `.hud-git-file-row{position:relative;min-width:0}.hud-git-file-row>.hud-git-file-btn{width:100%}.hud-git-file-actions{position:absolute;top:0;bottom:0;right:0;z-index:1;display:flex;align-items:center;gap:2px;padding-left:18px;background:linear-gradient(90deg,transparent 0,var(--hud-surface-bg) 18px);opacity:0;visibility:hidden;transition:opacity .12s var(--ds-ease-in-out,ease)}.hud-git-file-row:hover .hud-git-file-actions,.hud-git-dir-row:hover .hud-git-file-actions,.hud-git-file-row:has(:focus-visible) .hud-git-file-actions,.hud-git-dir-row:has(:focus-visible) .hud-git-file-actions,.hud-git-file-actions:focus-within{opacity:1;visibility:visible}.hud-git-file-action{flex:none;width:22px;height:22px;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer;display:inline-flex;align-items:center;justify-content:center;padding:0}.hud-git-file-action:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent);color:var(--dsw-alias-label-primary)}.hud-git-file-action:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:-1px}.hud-git-dir-row{position:relative;display:flex;align-items:center;gap:2px;min-width:0;height:26px;border-radius:6px;color:var(--dsw-alias-label-primary)}.hud-git-dir-row:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,transparent)}.hud-git-dir-btn{flex:1 1 auto;min-width:0;display:flex;align-items:center;gap:4px;border:0;background:transparent;color:inherit;font:inherit;font-size:13px;line-height:24px;padding:2px 4px;cursor:pointer;text-align:left;border-radius:6px}.hud-git-dir-btn:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:-2px}.hud-git-tree-caret{flex:none;width:16px;height:16px;display:inline-flex;align-items:center;justify-content:center;font-size:13px;line-height:1;color:var(--dsw-alias-label-secondary);transition:transform .15s var(--ds-ease-in-out,ease)}.hud-git-tree-caret[data-collapsed=true]{transform:rotate(-90deg)}.hud-git-dir-name{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:500}@media(hover:none){.hud-git-file-actions{opacity:1;visibility:visible}}.hud-output-section .hud-output-row,.hud-output-section .hud-list-more{padding-left:4px}.hud-output-row{align-items:center}.hud-output-ext{flex:none;box-sizing:border-box;width:26px;height:20px;display:inline-flex;align-items:center;justify-content:center;border-radius:6px;border:1px solid color-mix(in srgb,var(--dsw-alias-state-business-primary) 30%,transparent);background:color-mix(in srgb,var(--dsw-alias-state-business-primary) 14%,transparent);color:var(--dsw-alias-state-business-primary);font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-weight:700;line-height:18px;overflow:hidden;text-transform:lowercase}.hud-output-ext[data-len='1'],.hud-output-ext[data-len='2']{font-size:11px}.hud-output-ext[data-len='3']{font-size:9.5px}.hud-output-ext[data-len='4']{font-size:8.5px}.hud-output-ext[data-len='5']{font-size:7.5px}.hud-output-ext[data-len='6']{font-size:7px}.hud-output-ext[data-len='7']{font-size:6.5px}.hud-output-ext{letter-spacing:0}.hud-changelog-date{margin-left:auto;flex:none;font-weight:400;font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary);font-variant-numeric:tabular-nums}.hud-guide-toc-date{margin-left:auto;flex:none;font-size:10.5px;line-height:16px;color:var(--dsw-alias-label-tertiary);font-variant-numeric:tabular-nums}.hud-guide-toc-item .hud-guide-toc-label{flex:1 1 auto;min-width:0}.hud-guide-toc-main{flex:1 1 auto;min-width:0;display:flex;align-items:center;gap:6px}.hud-guide-toc-main>.hud-guide-toc-label{flex:0 1 auto;min-width:0}.hud-guide-toc-badge{margin-left:0}.hud-guide-toc-item[data-active=true] .hud-guide-toc-badge{background:color-mix(in srgb,var(--dsw-alias-state-business-primary) 22%,transparent)}.hud-panel-body>.hud-section>.hud-module-head,.hud-panel-pin>.hud-section>.hud-module-head{position:sticky;top:0;z-index:3;background:var(--hud-surface-bg)}.hud-panel-body>.hud-section:not(:first-child)>.hud-module-head[data-stuck=true]::before,.hud-panel-pin>.hud-section:not(:first-child)>.hud-module-head[data-stuck=true]::before{content:'';position:absolute;left:0;right:0;top:0;height:1px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 9%,transparent)}.hud-panel[data-style=sidebar] .hud-panel-body>.hud-section>.hud-module-head::before,.hud-panel[data-style=sidebar] .hud-panel-pin>.hud-section>.hud-module-head::before{content:'';position:absolute;left:0;right:0;top:0;height:1px;pointer-events:none}.hud-panel[data-style=sidebar] .hud-panel-body>.hud-section>.hud-module-head::before,.hud-panel[data-style=sidebar] .hud-panel-pin>.hud-section>.hud-module-head::before{background:linear-gradient(to right,transparent 14px,color-mix(in srgb,var(--dsw-alias-label-primary) 9%,transparent) 14px,color-mix(in srgb,var(--dsw-alias-label-primary) 9%,transparent) calc(100% - 14px),transparent calc(100% - 14px))}@media(prefers-reduced-motion:reduce){.hud-git-file-actions,.hud-git-tree-caret{transition:none}}`;
				// v0.21.2：Git 模块的加载态（快照未到时先占位，标题行不摆按钮）。
				tag.textContent += `.hud-git-loading{display:flex;align-items:center;gap:7px;padding:2px 14px 8px;font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary)}.hud-git-loading::before{content:"";flex:none;width:6px;height:6px;border-radius:50%;background:currentColor;animation:hud-git-loading-pulse 1.2s ease-in-out infinite}@keyframes hud-git-loading-pulse{0%,100%{opacity:.25}50%{opacity:1}}@media(prefers-reduced-motion:reduce){.hud-git-loading::before{animation:none;opacity:.6}}`;
				// v0.21.7（issue #3）：git 错误终态样式——标题用错误色，正文用次要色，重试按钮单独一行
				tag.textContent += `.hud-git-error{display:flex;flex-direction:column;gap:4px;padding:2px 14px 8px}.hud-git-error-title{font-size:12px;line-height:18px;font-weight:600;color:var(--dsw-alias-state-error-primary)}.hud-git-error-detail{font-size:11.5px;line-height:17px;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}.hud-git-error .hud-btn-small{align-self:flex-start;margin-top:2px}`;
				// v0.21.2：设置左栏的置顶按钮，以及「压缩 / 交接」拆分按钮。
				tag.textContent += `.hud-settings-pin{flex:none;width:18px;height:22px;display:inline-flex;align-items:center;justify-content:center;padding:0;border:0;border-radius:6px;background:0 0;color:var(--dsw-alias-label-secondary);cursor:pointer;transition:background .12s var(--ds-ease-in-out,ease),opacity .12s var(--ds-ease-in-out,ease)}.hud-settings-pin .hud-icon,.hud-settings-pin .hud-official-icon{color:inherit}.hud-settings-pin:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent)}.hud-settings-pin:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:-2px}.hud-settings-pin:disabled{opacity:.35;cursor:not-allowed}.hud-settings-pin[data-pinned=true]{color:var(--dsw-alias-label-primary);background:color-mix(in srgb,var(--dsw-alias-label-primary) 12%,transparent)}.hud-settings-pin[data-pinned=true]:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-label-primary) 18%,transparent)}.hud-settings-card[data-pinned=true] .hud-settings-grip{opacity:.4;cursor:default}.hud-settings-card[data-pinned=true] .hud-settings-card-label{cursor:pointer}`;
				// v0.21.2：「压缩」与下拉图标合成一个拆分按钮（文字区 │ 下拉区），菜单用官方圆角菜单样式。
				tag.textContent += `.hud-split{flex:none;display:inline-flex;align-items:stretch;box-sizing:border-box;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--hud-surface-bg);overflow:hidden}.hud-split-main{box-sizing:border-box;flex:1 1 auto;min-width:0;border:0;background:transparent;color:var(--dsw-alias-label-primary);padding:4px 8px;font-family:inherit;font-size:12px;line-height:18px;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.hud-split-toggle{box-sizing:border-box;flex:none;width:22px;display:inline-flex;align-items:center;justify-content:center;padding:0;border:0;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer;font-size:9px;line-height:1}.hud-split-divider{flex:none;width:1px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 14%,transparent)}.hud-split-main:hover:not(:disabled),.hud-split-toggle:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent)}.hud-split-main:focus-visible,.hud-split-toggle:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:-2px}.hud-split-main:disabled,.hud-split-toggle:disabled{opacity:.5;cursor:not-allowed}.hud-split-toggle[data-open=true]{color:var(--dsw-alias-label-primary);background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent)}`;
				// v0.22.0：悬浮按钮语义色（绿=新增/确认，红=删除/撤销）、便笺编辑视图的切换按钮、计划清单行的悬浮操作区。
				tag.textContent += `.hud-icon{color:var(--dsw-alias-label-primary)}.hud-ic-btn[data-tone=info] .hud-icon,.hud-git-file-action[data-tone=info] .hud-icon{color:inherit}.hud-ic-btn[data-tone=success] .hud-icon,.hud-git-file-action[data-tone=success] .hud-icon{color:inherit}.hud-ic-btn[data-tone=danger] .hud-icon,.hud-git-file-action[data-tone=danger] .hud-icon{color:inherit}.hud-ic-btn[data-tone=info]{color:var(--dsw-alias-state-business-primary)}.hud-ic-btn[data-tone=success]{color:var(--dsw-alias-state-success-primary)}.hud-ic-btn[data-tone=info]:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent);color:var(--dsw-alias-state-business-primary)}.hud-ic-btn[data-tone=success]:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent);color:var(--dsw-alias-state-success-primary)}.hud-ic-btn[data-tone=danger]{color:var(--dsw-alias-state-error-primary)}.hud-ic-btn[data-tone=danger]:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent);color:var(--dsw-alias-state-error-primary)}.hud-git-file-action[data-tone=info]{color:var(--dsw-alias-state-business-primary)}.hud-git-file-action[data-tone=success]{color:var(--dsw-alias-state-success-primary)}.hud-git-file-action[data-tone=info]:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent);color:var(--dsw-alias-state-business-primary)}.hud-git-file-action[data-tone=success]:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent);color:var(--dsw-alias-state-success-primary)}.hud-git-file-action[data-tone=danger]{color:var(--dsw-alias-state-error-primary)}.hud-git-file-action[data-tone=danger]:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent);color:var(--dsw-alias-state-error-primary)}
.hud-note-switch{display:inline-flex;align-items:center;gap:2px;flex:none}.hud-note-switch-btn{width:22px;height:22px;display:inline-flex;align-items:center;justify-content:center;padding:0;border:1px solid var(--dsw-alias-border-l2);border-radius:6px;background:0 0;color:var(--dsw-alias-label-secondary);font:inherit;font-size:14px;line-height:1;cursor:pointer}.hud-note-switch-btn:hover:not(:disabled){color:var(--dsw-alias-label-primary);background:color-mix(in srgb,var(--dsw-alias-label-primary) 4%,transparent)}.hud-note-switch-btn:disabled{opacity:.4;cursor:default}.hud-git-file-row:hover .hud-file-diff,.hud-git-dir-row:hover .hud-file-diff,.hud-git-file-row:has(:focus-visible) .hud-file-diff,.hud-git-dir-row:has(:focus-visible) .hud-file-diff{visibility:hidden}`;
				// v0.22.3：上下文折叠保留进度条、产物行悬浮操作栏、Git graph 定位到 Head 的样式。
				tag.textContent += `.hud-context-row-folded{padding-bottom:10px}.hud-output-item{position:relative;min-width:0}.hud-output-item>.hud-output-row{width:100%}.hud-output-actions{position:absolute;top:0;bottom:0;right:0;z-index:1;display:flex;align-items:center;gap:2px;padding-left:18px;background:linear-gradient(90deg,transparent 0,var(--hud-surface-bg) 18px);opacity:0;visibility:hidden;transition:opacity .12s var(--ds-ease-in-out,ease)}.hud-output-item:hover .hud-output-actions,.hud-output-item:has(:focus-visible) .hud-output-actions,.hud-output-actions:focus-within{opacity:1;visibility:visible}.hud-output-actions .hud-ic-btn{width:22px;height:22px}.hud-output-actions .hud-menu-app-icon{width:14px;height:14px;border-radius:3px;display:block}@media(hover:none){.hud-output-actions{opacity:1;visibility:visible}}.hud-git-item[data-locate=true]{background:color-mix(in srgb,var(--dsw-alias-state-business-primary) 12%,transparent);outline:1px solid color-mix(in srgb,var(--dsw-alias-state-business-primary) 40%,transparent);outline-offset:-1px}@media(prefers-reduced-motion:reduce){.hud-output-actions{transition:none}}`;
				tag.textContent += `body:has([data-hud-official-update])>[role="presentation"]:has([data-plugin-update]){z-index:2147483006}`;
				// v0.24.x：便笺菜单对齐官方输入框，并为便笺输入框加 token 高亮镜像层。
				tag.textContent += `
.hud-note-menu{width:min(440px,calc(100vw - 16px));max-height:var(--hud-note-menu-max,400px);padding:6px;border-radius:12px;border:1px solid var(--dsw-alias-border-l2);background:var(--hud-surface-bg,var(--dsw-static-neutral-bluish-00));box-shadow:0 14px 34px rgba(0,0,0,.18)}
.hud-note-menu-group{padding:6px 8px 2px;font-size:11px;font-weight:500;line-height:16px;color:var(--dsw-alias-label-tertiary)}
.hud-note-menu-item{display:flex;align-items:center;gap:8px;min-height:34px;padding:6px 8px;border-radius:8px;font-size:13px;line-height:20px}
.hud-note-menu-icon{flex:none;width:14px;height:14px;display:inline-flex;align-items:center;justify-content:center;color:var(--dsw-alias-menu-icon,var(--dsw-alias-label-secondary))}
.hud-note-menu-svg{width:14px;height:14px;display:block}
.hud-note-menu-name{flex:none;max-width:none;white-space:nowrap}
.hud-note-menu-desc{flex:1 1 0;min-width:0;margin-left:auto;text-align:right;font-size:12px;color:var(--dsw-alias-label-tertiary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.hud-note-menu-drill{flex:none;display:none;align-items:center;gap:4px;color:var(--dsw-alias-label-tertiary);font-size:10px;line-height:16px}
.hud-note-menu-item[data-active=true] .hud-note-menu-drill,.hud-note-menu-item:hover .hud-note-menu-drill{display:inline-flex}
.hud-note-menu-kbd{font:inherit;padding:0 4px;border-radius:4px;background:var(--dsw-alias-interactive-bg-hover,color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent));font-size:10px;line-height:16px}
.hud-note-menu-chevron{font-size:12px;line-height:16px}
.hud-note-editorbox{position:relative;display:block;border-radius:8px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 4%,transparent)}
.hud-note-editorbox>.hud-note-area{display:block;position:relative;z-index:1;background:transparent;caret-color:var(--dsw-alias-label-primary);overflow-y:auto;overflow-x:hidden;scrollbar-width:none;-ms-overflow-style:none}.hud-note-editorbox>.hud-note-area::-webkit-scrollbar{width:0;height:0;display:none}
.hud-note-editorbox[data-highlighted=true]>.hud-note-area{color:transparent}
.hud-note-editorbox>.hud-note-area,.hud-note-mirror{box-sizing:border-box;padding:8px 10px;border-width:1px;border-radius:8px;font-family:inherit;font-size:13px;font-weight:400;line-height:19px;white-space:pre-wrap;overflow-wrap:break-word}
.hud-note-editorbox>.hud-note-area::placeholder{color:var(--dsw-alias-label-tertiary)}
.hud-note-editorbox>.hud-note-area::selection{background:color-mix(in srgb,var(--dsw-alias-state-business-primary) 30%,transparent)}
.hud-note-mirror{position:absolute;inset:0;z-index:0;overflow:hidden;contain:layout paint;border-style:solid;border-color:transparent;color:var(--dsw-alias-label-primary);pointer-events:none;overflow-anchor:none}
.hud-note-editorbox[data-native-scroll=true]{timeline-scope:--hud-note-scroll}
.hud-note-editorbox[data-native-scroll=true]>.hud-note-area{scroll-timeline:--hud-note-scroll y}
.hud-note-editorbox[data-native-scroll=true]>.hud-note-mirror{container-type:size;overflow:clip}
.hud-note-editorbox[data-native-scroll=true] .hud-note-mirror-text{animation:hud-note-mirror-scroll linear both;animation-timeline:--hud-note-scroll}
@keyframes hud-note-mirror-scroll{from{transform:translateY(0)}to{transform:translateY(calc(100cqh - 100%))}}
.hud-note-token{color:var(--dsw-alias-state-business-primary);background:color-mix(in srgb,var(--dsw-alias-state-business-primary) 10%,transparent);border-radius:4px;box-decoration-break:clone;-webkit-box-decoration-break:clone}
.hud-note-native-menu{position:fixed;z-index:2147483002;width:440px;max-width:calc(100vw - 16px)}
.hud-note-native-menu>[data-trigger-menu]{position:relative;inset:auto;max-height:var(--hud-note-menu-height)!important}
/* 浮窗和侧栏共享编辑器布局，随实际面板宽度调整内边距与工具栏。 */
.hud-note-pane{--hud-note-pane-inset:18px;box-sizing:border-box;display:flex;flex-direction:column;height:100%;min-width:0;overflow:auto;color:var(--dsw-alias-label-primary)}
.hud-note-pane[data-image-drop=true]{outline:2px dashed var(--dsw-alias-state-business-primary);outline-offset:-3px}
.hud-note-pane[data-placement=sidebar]{--hud-note-pane-inset:14px}
.hud-note-pane>.hud-note-editor-head{flex:none;gap:10px;padding:12px var(--hud-note-pane-inset) 10px;border-bottom:1px solid var(--dsw-alias-border-l2)}
.hud-note-pane .hud-note-title-input{border:0;background:transparent;padding:5px 4px;border-radius:6px;font-size:17px;line-height:24px;font-weight:600}
.hud-note-pane .hud-note-switch{gap:0;padding:2px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-module-platform,transparent)}
.hud-note-pane .hud-note-switch-btn{width:26px;height:24px;border:0;border-radius:5px;font-size:17px}
.hud-note-pane .hud-note-editor-content{display:flex;flex:1 0 auto;flex-direction:column;min-height:96px;gap:8px;padding:12px var(--hud-note-pane-inset)}
.hud-note-pane .hud-note-editor-content>.hud-note-images{flex:none;box-sizing:border-box;border:1px solid var(--dsw-alias-border-l2);border-radius:9px;background:var(--dsw-alias-bg-module-platform,transparent);padding:6px}
.hud-note-pane .hud-note-editor-content>.hud-note-wrap{flex:1 1 0;min-height:96px}
.hud-note-pane .hud-note-editorbox{height:100%;border-radius:10px;background:var(--dsw-alias-bg-module-platform,color-mix(in srgb,var(--dsw-alias-label-primary) 4%,transparent))}
.hud-note-pane .hud-note-editorbox>.hud-note-area,.hud-note-pane .hud-note-mirror{padding:11px 12px;border-radius:10px;font-size:14px;line-height:22px}
.hud-note-pane .hud-note-area-fixed{height:100%;max-height:none}
.hud-note-pane>.hud-note-actions{flex:none;padding:10px var(--hud-note-pane-inset);border-top:1px solid var(--dsw-alias-border-l2)}
.hud-note-buttons .hud-note-transfer{display:flex;align-items:center;justify-content:flex-end;flex-wrap:wrap;gap:6px;min-width:0;max-width:100%}
.hud-note-buttons .hud-note-clear{flex:none}
.hud-note-buttons .hud-btn-small{box-sizing:border-box;min-width:0;max-width:100%;min-height:30px;justify-content:center;padding:4px 9px;text-align:center}
.hud-note-buttons .hud-note-import{flex:0 1 auto;overflow-wrap:anywhere}
.hud-note-pane .hud-note-send{border-color:transparent;background:var(--dsw-alias-label-primary);color:var(--dsw-alias-bg-layer-1,var(--hud-surface-bg))}
.hud-note-pane .hud-note-send:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-label-primary) 85%,var(--dsw-alias-bg-layer-1))}
.hud-note-pane button:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:1px}
`;
				// v0.24.3：名称区「···」入口、悬停框内容与文件行更多按钮。
				// 名称区外层给 flex 尺寸，内层才是真正的横排：官方 HoverCard 会在锚点外再包一层
				// display:block 的 span，这层包裹由本文件自己提供，布局就不受官方内部样式影响。
				tag.textContent += `.hud-name-hover{flex:1 1 auto;min-width:0;display:block}.hud-name-row{display:flex;align-items:center;gap:2px;min-width:0;width:100%;box-sizing:border-box;padding:2px 6px;margin:-2px -6px;border-radius:6px;cursor:pointer;transition:background .12s var(--ds-ease-in-out,ease)}.hud-name-row:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent)}.hud-name-row .hud-more-btn{margin-left:auto}.hud-name-row>.hud-workspace-cube{margin-right:3px}.hud-name-row>.hud-workspace-name,.hud-name-row>.hud-session-name{padding:0;margin:0;border-radius:0;cursor:pointer}.hud-name-row>.hud-module-title,.hud-name-row>.hud-session-name{flex:0 1 auto;min-width:0}.hud-more-btn{flex:none;width:20px;height:20px;display:inline-flex;align-items:center;justify-content:center;padding:0;border:0;border-radius:6px;background:0 0;color:var(--dsw-alias-label-tertiary);cursor:pointer}.hud-name-row .hud-more-btn{opacity:0;visibility:hidden;transition:opacity .12s var(--ds-ease-in-out,ease)}.hud-name-row:hover .hud-more-btn,.hud-name-row:focus-within .hud-more-btn,.hud-name-row .hud-more-btn:focus-visible{opacity:1;visibility:visible}.hud-more-btn:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent);color:var(--dsw-alias-label-primary)}.hud-more-btn:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:-1px}.hud-more-btn .hud-icon{color:inherit}.hud-hovercard{display:flex;flex-direction:column;gap:8px;min-width:0;max-width:100%}.hud-hovercard-title{min-width:0;max-width:100%;font-size:14px;line-height:20px;color:var(--dsw-alias-label-primary);overflow-wrap:anywhere}.hud-hovercard-path{min-width:0;max-width:100%;font-size:12px;line-height:16px;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere;word-break:break-all}.hud-hovercard-preset{display:flex;align-items:center;gap:5px;min-width:0;font-size:12px;line-height:16px;color:var(--dsw-alias-label-tertiary);overflow-wrap:anywhere}.hud-hovercard-time{min-width:0;max-width:100%;font-size:12px;line-height:16px;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}.hud-hovercard-status{display:flex;flex-wrap:wrap;align-items:center;gap:8px;min-width:0;max-width:100%;font-size:12px;line-height:20px;color:var(--dsw-alias-label-tertiary)}@media(hover:none){.hud-more-btn{opacity:1;visibility:visible}}`;
				// MCP 列表弹窗的滚动容器与数字步进器的置灰样式。
				tag.textContent += `.hud-mcp-popup-body{overflow-y:auto;overscroll-behavior:contain;max-height:min(60vh,560px);--dsh-scrollbar-thumb:var(--dsw-alias-scrollbar-bg-l2);--dsh-scrollbar-thumb-hover:var(--dsw-alias-scrollbar-hover-l2)}.hud-number-stepper[data-disabled=true]{opacity:.55}.hud-number-stepper[data-disabled=true] .hud-number-input{cursor:not-allowed}.hud-number-input:disabled{opacity:.5;cursor:not-allowed}.hud-mcp-icon{flex:none;width:28px;height:28px;border-radius:8px;object-fit:contain;box-sizing:border-box}.hud-mcp-icon[data-empty=true]{display:inline-flex;align-items:center;justify-content:center}.hud-mcp-name{display:flex;align-items:center;gap:6px;min-width:0}.hud-mcp-name-text{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.hud-mcp-failed{flex:none;border-radius:999px;padding:0 7px;font-size:11px;line-height:17px;font-weight:400;color:var(--dsw-alias-state-error-primary);background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 14%,transparent)}.hud-mcp-gear{margin-left:0;color:var(--dsw-alias-label-secondary)}.hud-mcp-gear:hover:not(:disabled){color:var(--dsw-alias-label-primary)}`;
				// v0.25.3：输入框快捷按钮、便笺缩略图序号/引用按钮，以及正文中的橙色图片引用。
				tag.textContent += `
.hud-composer-note-wrap{display:inline-flex;align-items:center;flex:none}
.hud-composer-note{flex:none;width:28px;height:28px;display:inline-flex;align-items:center;justify-content:center;padding:0;border:0;border-radius:8px;background:transparent;color:var(--dsw-alias-label-primary);cursor:pointer;transition:background .12s var(--ds-ease-in-out,ease)}
.hud-composer-note:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover,color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent))}
.hud-composer-note:active:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-label-primary) 12%,transparent)}
.hud-composer-note:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:1px}
.hud-composer-note:disabled{opacity:.38;cursor:not-allowed}
.hud-composer-note:disabled .hud-icon{color:var(--dsw-alias-label-tertiary)}
.hud-note-thumb-index{position:absolute;top:3px;left:3px;z-index:1;box-sizing:border-box;min-width:16px;height:18px;padding:0 4px;display:inline-flex;align-items:center;justify-content:center;border-radius:999px;background:rgba(0,0,0,.68);color:#fff;font-size:10.5px;font-weight:600;line-height:18px;font-variant-numeric:tabular-nums;pointer-events:none;transition:opacity .12s var(--ds-ease-in-out,ease)}
.hud-note-thumb-ref{position:absolute;top:22px;right:2px;z-index:2;width:18px;height:18px;display:inline-flex;align-items:center;justify-content:center;padding:0;border:0;border-radius:999px;background:rgba(0,0,0,.62);color:#fff;cursor:pointer;opacity:0;visibility:hidden;transition:opacity .12s var(--ds-ease-in-out,ease),background .12s var(--ds-ease-in-out,ease)}
.hud-note-thumb-ref .hud-icon{color:#fff}
.hud-note-thumb-ref:hover{background:rgba(0,0,0,.82)}
.hud-note-thumb-ref:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:1px}
.hud-note-thumb:hover .hud-note-thumb-index,.hud-note-thumb:has(:focus-visible) .hud-note-thumb-index{opacity:0;visibility:hidden}
.hud-note-thumb:hover .hud-note-thumb-ref,.hud-note-thumb:has(:focus-visible) .hud-note-thumb-ref{opacity:1;visibility:visible}
@media(hover:none){.hud-note-thumb-ref{opacity:1;visibility:visible}}
.hud-note-thumb-copy{position:absolute;top:42px;right:2px;z-index:2;width:18px;height:18px;display:inline-flex;align-items:center;justify-content:center;padding:0;border:0;border-radius:50%;background:rgba(0,0,0,.62);color:#fff;cursor:pointer;opacity:0;transition:opacity .12s var(--ds-ease-in-out,ease)}
.hud-note-thumb-copy .hud-icon{color:inherit}
.hud-note-thumb-copy:hover{background:rgba(0,0,0,.82)}
.hud-note-thumb-copy:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:1px}
.hud-note-thumb:hover .hud-note-thumb-copy,.hud-note-thumb:focus-within .hud-note-thumb-copy{opacity:1}
.hud-note-thumb:not(:hover):not(:focus-within) .hud-note-thumb-copy{pointer-events:none}
@media(hover:none){.hud-note-thumb .hud-note-thumb-copy{opacity:1;pointer-events:auto}}
.hud-note-zoom-copy{padding-inline:10px;font-size:12px;white-space:nowrap}
.hud-note-ref{color:var(--dsw-alias-state-warn-primary,#f08a24)}
.hud-note-ref[data-deleted=true]{color:var(--dsw-alias-state-error-primary,#d92d20);text-decoration:line-through}
.hud-git-tip{box-sizing:border-box;max-height:calc(100vh - 16px);overflow-x:hidden;overflow-y:auto;overscroll-behavior:contain}
.hud-git-tip-subject{white-space:pre-wrap}
`;
				tag.textContent += ".hud-plugin-version[data-abnormal=true]{color:var(--dsw-alias-state-error-primary);background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 12%,transparent)}";
				// v0.25.3：右置 HUD 时限制宿主解析出的有效会话宽度，避免拖得过宽后宿主撤掉末端预留。
				tag.textContent += hudWidthGuardCss("card") + hudWidthGuardCss("sidebar") + hudWidthGuardProbeCss();
				// v0.26.0：时间线活动任务树的 8px 分段进度条与百分比（复刻官方时间线样式）。
				tag.textContent += `
.hud-task-progress-row{display:flex;align-items:center;gap:10px;min-width:0}
.hud-task-progress{box-sizing:border-box;position:relative;display:flex;isolation:isolate;flex:1 1 auto;height:8px;min-width:24px;background:var(--dsw-alias-bg-layer-1);border:0.5px solid var(--dsw-alias-border-l1);border-radius:8px;overflow:hidden}
.hud-task-progress>span{position:relative;display:block;height:100%;flex:none;min-width:0;background:var(--hud-task-progress-color,var(--dsw-alias-label-secondary));border-radius:inherit;transition:width 320ms cubic-bezier(.2,.8,.2,1),background-color 180ms ease}
.hud-task-progress[data-status=done]{--hud-task-progress-color:var(--dsw-alias-state-success-primary)}
.hud-task-progress[data-status=active]{--hud-task-progress-color:var(--dsw-alias-state-business-primary,var(--dsw-alias-link))}
.hud-task-progress[data-status=blocked]{--hud-task-progress-color:var(--dsw-alias-state-warn-primary)}
.hud-task-progress[data-status=paused],.hud-task-progress[data-status=pending]{--hud-task-progress-color:var(--dsw-alias-label-secondary)}
.hud-task-progress>[data-part=done]{background:var(--dsw-alias-state-success-primary)}
.hud-task-progress>[data-part=active]{background:var(--dsw-alias-state-business-primary,var(--dsw-alias-link))}
.hud-task-progress>[data-part=pending]{background:var(--dsw-alias-bg-base)}
.hud-task-progress>[data-part=blocked]{background:repeating-linear-gradient(135deg,color-mix(in srgb,var(--dsw-alias-label-secondary) 22%,var(--dsw-alias-bg-base)) 0 3px,var(--dsw-alias-bg-base) 3px 6px)}
.hud-task-progress>.hud-task-progress-flow{position:absolute;inset-block:0;inset-inline-start:0;background:transparent;border-radius:inherit;overflow:hidden;pointer-events:none}
.hud-task-progress>.hud-task-progress-flow[data-flow=true]:after{content:'';position:absolute;inset:0;background:linear-gradient(100deg,transparent 15%,color-mix(in srgb,var(--dsw-alias-bg-base) 35%,transparent) 50%,transparent 85%);transform:translateX(-100%);animation:hud-task-flow 3s linear infinite}
@keyframes hud-task-flow{to{transform:translateX(100%)}}
.hud-task-progress-percent{flex:none;font-size:12px;line-height:18px;font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-secondary)}
@media(prefers-reduced-motion:reduce){.hud-task-progress>span{transition:none}.hud-task-progress>.hud-task-progress-flow[data-flow=true]:after{animation:none}}
`;
				// v0.26.1：便笺模块界面优化——纸笺式便笺条（蓝色书签边 + 单行标题）、空态插画，
				// 以及内联编辑、浮窗与侧栏编辑器共用的标题/工具/正文/底栏样式。全部取宿主 token，深浅主题通用。
				tag.textContent += `
.hud-note-list-view,.hud-note-editor,.hud-note-pane{--hud-note-edge:var(--dsw-alias-state-business-primary,#4176e6);--hud-note-slip:color-mix(in srgb,var(--dsw-alias-label-primary) 3.5%,var(--hud-surface-bg));--hud-note-slip-hover:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,var(--hud-surface-bg));--hud-note-quiet-bg:color-mix(in srgb,var(--dsw-alias-label-primary) 5%,transparent);--hud-note-quiet-bg-hover:color-mix(in srgb,var(--dsw-alias-label-primary) 9%,transparent);--hud-note-paper:color-mix(in srgb,var(--dsw-alias-label-primary) 3%,var(--hud-surface-bg));--hud-note-paper-line:color-mix(in srgb,var(--dsw-alias-label-primary) 9%,transparent);--hud-note-hairline:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent);--hud-note-art-back:color-mix(in srgb,var(--hud-note-edge) 16%,transparent);--hud-note-art-front:var(--dsw-alias-bg-layer-1,var(--hud-surface-bg));--hud-note-art-line:var(--dsw-alias-border-l3);--hud-note-art-text:color-mix(in srgb,var(--dsw-alias-label-primary) 22%,transparent)}
.hud-note-list-view{gap:8px}
.hud-note-list{gap:6px}
.hud-note-bar{align-items:center;gap:2px;min-height:36px;padding:6px 10px 6px 4px;border:1px solid transparent;border-radius:10px;--hud-note-bar-bg:var(--hud-note-slip);background:var(--hud-note-bar-bg);cursor:pointer;transition:transform .16s var(--ds-ease-in-out,ease),border-color .12s var(--ds-ease-in-out,ease),background-color .12s var(--ds-ease-in-out,ease)}
.hud-note-bar::before{content:'';position:absolute;left:0;top:9px;bottom:9px;width:3px;border-radius:0 3px 3px 0;background:var(--hud-note-edge);pointer-events:none;transition:top .16s var(--ds-ease-in-out,ease),bottom .16s var(--ds-ease-in-out,ease)}
.hud-note-bar:hover{--hud-note-bar-bg:var(--hud-note-slip-hover);border-color:var(--hud-note-hairline)}
.hud-note-bar:hover::before{top:7px;bottom:7px}
.hud-note-bar[data-dragging=true]{--hud-note-bar-bg:var(--hud-note-slip-hover);cursor:grabbing}
.hud-note-grip{align-self:center;width:20px;height:22px;margin:0 0 0 1px;color:var(--dsw-alias-label-tertiary);opacity:.75;transition:opacity .12s var(--ds-ease-in-out,ease),background-color .12s var(--ds-ease-in-out,ease),color .12s var(--ds-ease-in-out,ease)}
.hud-note-bar:hover .hud-note-grip{opacity:1;color:var(--dsw-alias-label-secondary)}
.hud-note-bar-title{display:block;flex:1 1 auto;min-width:0;padding:0;font-size:13px;line-height:19px;font-weight:500;color:var(--dsw-alias-label-primary);border-radius:4px}
.hud-note-bar-title:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:2px}
@media(hover:none){.hud-note-list .hud-note-bar-title{padding-right:92px}}
.hud-note-empty{display:flex;flex-direction:column;align-items:center;text-align:center;padding:12px 8px 14px;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px}
.hud-note-empty-art{display:inline-flex;margin-bottom:8px}
.hud-note-empty-art svg{display:block}
.hud-note-empty-art .hud-note-art-back{fill:var(--hud-note-art-back)}
.hud-note-empty-art .hud-note-art-front{fill:var(--hud-note-art-front);stroke:var(--hud-note-art-line);stroke-width:1.2}
.hud-note-empty-art .hud-note-art-accent{stroke:var(--hud-note-edge);stroke-width:2.2;stroke-linecap:round}
.hud-note-empty-art .hud-note-art-text{stroke:var(--hud-note-art-text);stroke-width:1.6;stroke-linecap:round}
.hud-note-empty-title{font-size:13px;line-height:19px;font-weight:500;color:var(--dsw-alias-label-primary)}
.hud-note-empty-hint{margin-top:2px;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary)}
.hud-note-list-actions{gap:8px}
.hud-note-list-actions .hud-btn-small,.hud-note-buttons .hud-btn-small{box-sizing:border-box;min-width:0;min-height:30px;justify-content:center;gap:5px;padding:5px 10px;border:1px solid transparent;border-radius:9px;background:var(--hud-note-quiet-bg);color:var(--dsw-alias-label-primary);font-size:12px;line-height:18px;font-weight:500;text-align:center;transition:background-color .12s var(--ds-ease-in-out,ease),color .12s var(--ds-ease-in-out,ease),border-color .12s var(--ds-ease-in-out,ease),opacity .12s var(--ds-ease-in-out,ease)}
.hud-note-list-actions .hud-btn-small:hover:not(:disabled),.hud-note-buttons .hud-btn-small:hover:not(:disabled){background:var(--hud-note-quiet-bg-hover)}
.hud-note-list-actions .hud-btn-small:disabled,.hud-note-buttons .hud-btn-small:disabled{opacity:.5}
.hud-note-buttons .hud-note-send{border-color:transparent;background:var(--dsw-alias-label-primary);color:var(--dsw-alias-bg-layer-1,var(--hud-surface-bg));font-weight:500}
.hud-note-buttons .hud-note-send:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-label-primary) 86%,var(--dsw-alias-bg-layer-1,var(--hud-surface-bg)));color:var(--dsw-alias-bg-layer-1,var(--hud-surface-bg))}
.hud-note-send .hud-icon{color:inherit}
.hud-module-head .hud-note-delete-all{box-sizing:border-box;flex:none;width:28px;height:28px;min-height:0;padding:0;border:0;border-radius:7px;background:transparent;color:var(--dsw-alias-label-secondary);font-size:11.5px;line-height:18px;font-weight:400;gap:4px}
.hud-module-head .hud-note-delete-all .hud-icon{color:inherit}
.hud-module-head .hud-note-delete-all:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 10%,transparent);color:var(--dsw-alias-state-error-primary)}
.hud-note-editor{gap:8px}
.hud-note-editor-head .hud-note-title-input{border:0;border-radius:8px;padding:5px 8px 5px 11px;background-color:transparent;background-image:linear-gradient(var(--hud-note-edge),var(--hud-note-edge));background-repeat:no-repeat;background-size:3px calc(100% - 12px);background-position:3px center;color:var(--dsw-alias-label-primary);font-size:15px;line-height:22px;font-weight:600;transition:background-color .12s var(--ds-ease-in-out,ease),box-shadow .12s var(--ds-ease-in-out,ease)}
.hud-note-editor-head .hud-note-title-input:hover{background-color:var(--hud-note-quiet-bg)}
.hud-note-editor-head .hud-note-title-input:focus-visible{outline:none;background-color:var(--hud-note-quiet-bg);box-shadow:0 0 0 2px color-mix(in srgb,var(--dsw-alias-state-business-primary) 38%,transparent)}
.hud-note-editor-head .hud-note-switch{gap:0;padding:2px;border:1px solid transparent;border-radius:9px;background:var(--hud-note-quiet-bg)}
.hud-note-editor-head .hud-note-switch-btn{width:26px;height:24px;border:0;border-radius:7px;background:transparent;color:var(--dsw-alias-label-secondary);font-size:13px;line-height:1;transition:background-color .12s var(--ds-ease-in-out,ease),color .12s var(--ds-ease-in-out,ease),opacity .12s var(--ds-ease-in-out,ease)}
.hud-note-editor-head .hud-note-switch-btn:hover:not(:disabled){background:var(--hud-note-quiet-bg-hover);color:var(--dsw-alias-label-primary)}
.hud-note-editor-head .hud-note-switch-btn:disabled{opacity:.4}
.hud-note-editor-head .hud-note-switch-btn svg{display:block}
.hud-note-editor-head .hud-note-find-toggle[aria-expanded=true]{background:var(--hud-note-quiet-bg-hover);color:var(--dsw-alias-state-business-primary)}
.hud-note-find{
  display:grid;flex:none;gap:6px;min-width:0;padding:7px;border:1px solid var(--hud-note-paper-line);border-radius:9px;
  background:var(--hud-note-quiet-bg)
}
.hud-note-find-row{display:flex;flex-wrap:wrap;align-items:center;gap:4px;min-width:0}
.hud-note-find-input{
  flex:1 1 90px;min-width:0;box-sizing:border-box;min-height:28px;border:1px solid var(--hud-note-paper-line);
  border-radius:6px;padding:4px 6px;background:var(--hud-note-paper);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px
}
.hud-note-find-count{min-width:0;color:var(--dsw-alias-label-secondary);font-size:11px;font-variant-numeric:tabular-nums}
.hud-note-find-icon{
  display:grid;place-items:center;flex:none;width:26px;height:28px;padding:0;border:0;border-radius:6px;
  background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer
}
.hud-note-find-icon:hover:not(:disabled){background:var(--hud-note-quiet-bg-hover);color:var(--dsw-alias-label-primary)}
.hud-note-find-icon:disabled{opacity:.4;cursor:default}
.hud-note-find .hud-btn-small{min-height:28px;justify-content:center;padding:3px 6px}
.hud-note-find :is(input,button):focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:-2px}
.hud-note-mirror [data-note-find-match]{background:color-mix(in srgb,var(--dsw-alias-state-warn-primary,#f08a24) 35%,transparent);border-radius:2px}
.hud-note-back{width:28px;height:28px;border:0;border-radius:8px;background:transparent;color:var(--dsw-alias-label-secondary);transition:background-color .12s var(--ds-ease-in-out,ease),color .12s var(--ds-ease-in-out,ease)}
.hud-note-back:hover{background:var(--hud-note-quiet-bg-hover);color:var(--dsw-alias-label-primary)}
.hud-note-back svg{display:block}
.hud-note-pane>.hud-note-editor-head{border-bottom-color:var(--hud-note-hairline)}
.hud-note-pane>.hud-note-actions{border-top-color:var(--hud-note-hairline)}
.hud-note-editor>.hud-note-actions{padding-top:10px;border-top:1px solid var(--hud-note-hairline)}
.hud-note-editor .hud-note-editorbox,.hud-note-pane .hud-note-editorbox{border-radius:12px;background:var(--hud-note-paper);box-shadow:inset 0 0 0 1px var(--hud-note-paper-line);transition:box-shadow .14s var(--ds-ease-in-out,ease),background-color .14s var(--ds-ease-in-out,ease)}
.hud-note-editor .hud-note-editorbox:focus-within,.hud-note-pane .hud-note-editorbox:focus-within{background:color-mix(in srgb,var(--dsw-alias-label-primary) 2%,var(--hud-surface-bg));box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--dsw-alias-state-business-primary) 48%,transparent),0 0 0 3px color-mix(in srgb,var(--dsw-alias-state-business-primary) 10%,transparent)}
.hud-note-editor .hud-note-editorbox>.hud-note-area,.hud-note-pane .hud-note-editorbox>.hud-note-area{border-style:solid;border-color:transparent;outline:none}
.hud-note-editor .hud-note-resize::after{left:50%;right:auto;width:30px;height:3px;margin-left:-15px;bottom:3px;border-radius:999px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 16%,transparent)}
.hud-note-editor .hud-note-resize:hover::after,.hud-note-editor .hud-note-resize:active::after{background:color-mix(in srgb,var(--dsw-alias-state-business-primary) 55%,transparent)}
.hud-note-pane .hud-note-editor-content>.hud-note-images{border-color:var(--hud-note-paper-line);border-radius:12px;background:var(--hud-note-paper)}
.hud-note-buttons .hud-note-clear .hud-settings-btn{padding:4px 8px;border-radius:8px;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px}
.hud-note-buttons .hud-note-clear .hud-settings-btn:hover:not(:disabled){background:var(--hud-note-quiet-bg);color:var(--dsw-alias-label-primary)}
.hud-note-list-actions .hud-btn-small:focus-visible,.hud-note-buttons .hud-btn-small:focus-visible,.hud-module-head .hud-note-delete-all:focus-visible,.hud-note-editor-head .hud-note-switch-btn:focus-visible,.hud-note-back:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:1px}
@media(prefers-reduced-motion:reduce){.hud-note-bar,.hud-note-bar::before,.hud-note-grip,.hud-note-list-actions .hud-btn-small,.hud-note-buttons .hud-btn-small,.hud-module-head .hud-note-delete-all,.hud-note-title-input,.hud-note-switch-btn,.hud-note-back,.hud-note-editorbox{transition:none}}

`;
				// v0.26.1：待办模块界面优化——单张清单纸上的紧凑行、浅底输入区、已完成分组与空态插画。
				// 只作用于 .hud-todo-view 内，不改动其它模块共用的 hud-list-more / hud-ic-btn 基础样式。
				tag.textContent += `
.hud-todo-view{--hud-todo-accent:var(--dsw-alias-state-business-primary,#4176e6);--hud-todo-sheet:color-mix(in srgb,var(--dsw-alias-label-primary) 3%,var(--hud-surface-bg));--hud-todo-row-hover:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,var(--hud-surface-bg));--hud-todo-quiet-bg:color-mix(in srgb,var(--dsw-alias-label-primary) 5%,transparent);--hud-todo-quiet-bg-hover:color-mix(in srgb,var(--dsw-alias-label-primary) 9%,transparent);--hud-todo-hairline:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent);display:flex;flex-direction:column;gap:6px;min-width:0}
.hud-todo-view .hud-todo-input-row{gap:6px;align-items:center}
.hud-todo-view .hud-todo-input{box-sizing:border-box;flex:1 1 auto;min-width:0;min-height:34px;padding:7px 11px;border:1px solid transparent;border-radius:10px;background:var(--hud-todo-quiet-bg);color:var(--dsw-alias-label-primary);font-size:13px;line-height:19px;font-family:inherit;transition:background-color .12s var(--ds-ease-in-out,ease),box-shadow .12s var(--ds-ease-in-out,ease)}
.hud-todo-view .hud-todo-input:hover{background:var(--hud-todo-quiet-bg-hover)}
.hud-todo-view .hud-todo-input:focus-visible{outline:none;background:color-mix(in srgb,var(--dsw-alias-label-primary) 3%,var(--hud-surface-bg));box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--hud-todo-accent) 48%,transparent),0 0 0 3px color-mix(in srgb,var(--hud-todo-accent) 10%,transparent)}
.hud-todo-view .hud-todo-input::placeholder{color:var(--dsw-alias-label-tertiary)}
.hud-todo-view .hud-todo-add{flex:none;width:30px;height:30px;border-radius:9px;background:var(--hud-todo-quiet-bg);color:var(--dsw-alias-label-secondary);transition:background-color .12s var(--ds-ease-in-out,ease),color .12s var(--ds-ease-in-out,ease),opacity .12s var(--ds-ease-in-out,ease)}
.hud-todo-view .hud-todo-add .hud-icon{color:inherit}
.hud-todo-view .hud-todo-add:hover:not(:disabled){background:var(--hud-todo-quiet-bg-hover);color:var(--dsw-alias-label-primary)}
.hud-todo-view .hud-todo-add:not(:disabled){background:color-mix(in srgb,var(--hud-todo-accent) 11%,transparent);color:var(--hud-todo-accent)}
.hud-todo-view .hud-todo-add:not(:disabled):hover{background:color-mix(in srgb,var(--hud-todo-accent) 17%,transparent);color:var(--hud-todo-accent)}
.hud-todo-view .hud-todo-add:disabled{opacity:.45;cursor:not-allowed}
.hud-todo-view .hud-todo-list{gap:2px;padding:4px;border-radius:12px;background:var(--hud-todo-sheet)}
.hud-todo-view .hud-todo-item{box-sizing:border-box;position:relative;align-items:center;gap:4px;min-height:36px;padding:5px 8px 5px 4px;border:1px solid transparent;border-radius:9px;--hud-todo-bg:var(--hud-todo-sheet);background:var(--hud-todo-bg);transition:transform .16s var(--ds-ease-in-out,ease),border-color .12s var(--ds-ease-in-out,ease),background-color .12s var(--ds-ease-in-out,ease)}
.hud-todo-view .hud-todo-item:not([data-dragging=true]):hover{--hud-todo-bg:var(--hud-todo-row-hover);border-color:transparent}
.hud-todo-view .hud-todo-item[data-dragging=true]{--hud-todo-bg:color-mix(in srgb,var(--hud-todo-accent) 10%,var(--hud-surface-bg));background:var(--hud-todo-bg);border-color:transparent;outline:1px dashed color-mix(in srgb,var(--hud-todo-accent) 55%,transparent);outline-offset:-1px}
.hud-todo-view .hud-todo-grip{align-self:center;width:20px;height:22px;min-height:0;margin:0;padding:0;border-radius:6px;color:var(--dsw-alias-label-tertiary);opacity:.7;transition:opacity .12s var(--ds-ease-in-out,ease),background-color .12s var(--ds-ease-in-out,ease),color .12s var(--ds-ease-in-out,ease)}
.hud-todo-view .hud-todo-item:hover .hud-todo-grip,.hud-todo-view .hud-todo-item:has(:focus-visible) .hud-todo-grip,.hud-todo-view .hud-todo-item[data-dragging=true] .hud-todo-grip{opacity:1}
.hud-todo-view .hud-todo-check{flex:none;width:24px;height:24px;border-radius:999px;color:var(--dsw-alias-label-secondary);transition:background-color .12s var(--ds-ease-in-out,ease),color .12s var(--ds-ease-in-out,ease)}
.hud-todo-view .hud-todo-check .hud-icon{color:inherit}
.hud-todo-view .hud-todo-check:hover:not(:disabled){background:var(--hud-todo-quiet-bg-hover);color:var(--hud-todo-accent)}
.hud-todo-view .hud-todo-text{flex:1 1 auto;min-width:0;padding:0;border-radius:4px;font-size:13px;line-height:19px;color:var(--dsw-alias-label-primary);cursor:pointer;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;line-clamp:2;overflow:hidden;text-overflow:ellipsis;overflow-wrap:anywhere}
.hud-todo-view .hud-todo-text:focus-visible{outline:2px solid var(--hud-todo-accent);outline-offset:2px}
.hud-todo-view .hud-todo-item[data-done=true] .hud-todo-text{color:var(--dsw-alias-label-secondary);text-decoration:line-through;text-decoration-color:color-mix(in srgb,currentColor 55%,transparent)}
.hud-todo-view .hud-todo-actions{right:4px;gap:2px}
.hud-todo-view .hud-todo-edit{box-sizing:border-box;flex:1 1 auto;min-width:0;padding:4px 9px;border:1px solid color-mix(in srgb,var(--hud-todo-accent) 45%,transparent);border-radius:8px;background:var(--hud-surface-bg);color:var(--dsw-alias-label-primary);font-size:13px;line-height:19px;font-family:inherit;outline:none}
.hud-todo-view .hud-todo-edit:focus-visible{outline:none;box-shadow:0 0 0 3px color-mix(in srgb,var(--hud-todo-accent) 10%,transparent)}
.hud-todo-view .hud-todo-done-bar{display:flex;align-items:center;gap:4px;min-height:28px;margin-top:2px;padding:4px 0 0 2px;border-top:1px solid var(--hud-todo-hairline)}
.hud-todo-view .hud-todo-done-bar:first-child{margin-top:0;padding-top:0;border-top:0}
.hud-todo-view .hud-todo-done-toggle{display:inline-flex;align-items:center;gap:4px;min-width:0;height:24px;padding:0 6px 0 2px;border:0;border-radius:7px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;line-height:18px;font-weight:500;cursor:pointer;transition:background-color .12s var(--ds-ease-in-out,ease),color .12s var(--ds-ease-in-out,ease)}
.hud-todo-view .hud-todo-done-toggle:hover{background:var(--hud-todo-quiet-bg-hover);color:var(--dsw-alias-label-primary)}
.hud-todo-view .hud-todo-done-toggle:focus-visible,.hud-todo-view .hud-todo-clear-done:focus-visible{outline:2px solid var(--hud-todo-accent);outline-offset:1px}
.hud-todo-view button:focus-visible{outline:2px solid var(--hud-todo-accent);outline-offset:1px}
.hud-todo-view .hud-todo-done-chevron{display:inline-flex;flex:none;color:var(--dsw-alias-label-tertiary);transition:transform .16s var(--ds-ease-in-out,ease)}
.hud-todo-view .hud-todo-done-chevron[data-expanded=true]{transform:rotate(180deg)}
.hud-todo-view .hud-todo-done-label{white-space:nowrap;font-variant-numeric:tabular-nums}
.hud-todo-view .hud-todo-clear-done{flex:none;width:26px;height:24px;margin-left:auto;border-radius:7px;color:var(--dsw-alias-label-tertiary);transition:background-color .12s var(--ds-ease-in-out,ease),color .12s var(--ds-ease-in-out,ease)}
.hud-todo-view .hud-todo-clear-done .hud-icon{color:inherit}
.hud-todo-view .hud-todo-clear-done:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 10%,transparent);color:var(--dsw-alias-state-error-primary)}
.hud-todo-view .hud-todo-empty{display:flex;flex-direction:column;align-items:center;text-align:center;gap:8px;padding:10px 8px 6px;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px}
.hud-todo-view .hud-todo-empty-art{display:inline-flex}
.hud-todo-view .hud-todo-empty-art svg{display:block}
.hud-todo-view .hud-todo-art-ring{fill:none;stroke:var(--hud-todo-accent);stroke-width:1.6}
.hud-todo-view .hud-todo-art-tick{stroke:var(--hud-todo-accent);stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round}
.hud-todo-view .hud-todo-art-line{fill:color-mix(in srgb,var(--dsw-alias-label-primary) 24%,transparent)}
.hud-todo-view .hud-todo-art-ring-soft{stroke:color-mix(in srgb,var(--dsw-alias-label-primary) 26%,transparent)}
.hud-todo-view .hud-todo-art-line-soft{fill:color-mix(in srgb,var(--dsw-alias-label-primary) 14%,transparent)}
@media(hover:none){.hud-todo-view .hud-todo-text{padding-right:60px}}
@media(prefers-reduced-motion:reduce){.hud-todo-view .hud-todo-input,.hud-todo-view .hud-todo-add,.hud-todo-view .hud-todo-item,.hud-todo-view .hud-todo-grip,.hud-todo-view .hud-todo-check,.hud-todo-view .hud-todo-done-toggle,.hud-todo-view .hud-todo-done-chevron,.hud-todo-view .hud-todo-clear-done{transition:none}}
`;
				tag.textContent += `
/* v0.27.0：只给本轮模块附加样式。主题沿用宿主，数字用等宽数字特性对齐。 */
[data-hud-module],[data-hud-dialog]{
  --hud-ui-ink:var(--dsw-alias-label-primary);
  --hud-ui-muted:var(--dsw-alias-label-secondary);
  --hud-ui-blue:var(--dsw-alias-state-business-primary);
  --hud-ui-rule:color-mix(in srgb,var(--hud-ui-ink) 10%,transparent);
  --hud-ui-fill:color-mix(in srgb,var(--hud-ui-ink) 4%,transparent);
  --hud-ui-active:color-mix(in srgb,var(--hud-ui-blue) 9%,transparent);
}
[data-hud-module]>.hud-module-head{box-sizing:border-box;min-height:42px;padding-block:7px;gap:7px}
[data-hud-module]>.hud-module-head>.hud-icon{color:var(--hud-ui-muted)}
[data-hud-module]>.hud-module-head:hover:where([data-fold],button){box-shadow:inset 0 0 0 999px var(--hud-ui-fill)}
[data-hud-module] .hud-module-count{font-variant-numeric:tabular-nums}
[data-hud-module] :is(button,input):focus-visible,[data-hud-dialog] :is(button,input,textarea):focus-visible{
  outline:2px solid var(--hud-ui-blue);outline-offset:-2px
}

/* 弹窗标题、内容与底部操作分层；状态颜色沿用宿主语义色。 */
[data-hud-dialog]{
  box-sizing:border-box;width:min(var(--hud-dialog-width,470px),100%);
  border-radius:14px;background:var(--hud-surface-bg,var(--dsw-alias-bg-layer-2));
}
[data-hud-dialog]>.hud-modal-head{
  flex:none;min-width:0;padding:15px 16px 10px;gap:9px;border:0
}
[data-hud-dialog]>.hud-modal-head>.hud-icon{
  box-sizing:content-box;padding:6px;border-radius:8px;background:var(--hud-ui-active);color:var(--hud-ui-blue)
}
[data-hud-dialog] .hud-modal-title{font-size:15px;font-weight:650;line-height:21px;overflow-wrap:anywhere}
[data-hud-dialog] .hud-modal-close{
  min-height:30px;padding:4px 10px;border:0;border-radius:8px;background:var(--hud-ui-fill)
}
[data-hud-dialog] .hud-modal-close:hover:not(:disabled){background:var(--hud-ui-active)}
[data-hud-dialog] .hud-modal-close:disabled{opacity:.5;cursor:not-allowed}
[data-hud-dialog]>.hud-modal-body{min-width:0;padding:6px 16px 16px}

/* Git 历史：保留图线几何，给提交记录、日期和当前分支明确的阅读顺序。 */
[data-hud-dialog=graph]{--hud-dialog-width:760px}
[data-hud-dialog=graph]>.hud-git-graph-head{
  height:40px;padding:0 14px;align-items:center;box-sizing:border-box;
  background:color-mix(in srgb,var(--dsw-alias-label-primary) 3%,var(--hud-surface-bg));
  border-bottom:1px solid color-mix(in srgb,var(--dsw-alias-label-primary) 9%,transparent)
}
[data-hud-dialog=graph]>.hud-git-graph-head .hud-modal-close{
  align-self:center;border-radius:7px;border-color:transparent;
  background:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,transparent)
}
[data-hud-dialog=graph]>.hud-git-graph-head .hud-modal-close:hover:not(:disabled){
  background:color-mix(in srgb,var(--dsw-alias-label-primary) 11%,transparent)
}
/* 提交、MCP 与插件弹窗：顶部栏沿用 git graph 的高度、浅底色、分割线与关闭按钮。 */
[data-hud-dialog=commit]>.hud-modal-head,
[data-hud-dialog=mcp]>.hud-modal-head,
[data-hud-dialog=plugins]>.hud-modal-head{
  height:40px;padding:0 14px;align-items:center;box-sizing:border-box;
  background:color-mix(in srgb,var(--dsw-alias-label-primary) 3%,var(--hud-surface-bg));
  border-bottom:1px solid color-mix(in srgb,var(--dsw-alias-label-primary) 9%,transparent)
}
[data-hud-dialog=commit]>.hud-modal-head .hud-modal-close,
[data-hud-dialog=mcp]>.hud-modal-head .hud-modal-close,
[data-hud-dialog=plugins]>.hud-modal-head .hud-modal-close{
  align-self:center;border-radius:7px;border-color:transparent;
  background:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,transparent)
}
[data-hud-dialog=commit]>.hud-modal-head .hud-modal-close:hover:not(:disabled),
[data-hud-dialog=mcp]>.hud-modal-head .hud-modal-close:hover:not(:disabled),
[data-hud-dialog=plugins]>.hud-modal-head .hud-modal-close:hover:not(:disabled){
  background:color-mix(in srgb,var(--dsw-alias-label-primary) 11%,transparent)
}
[data-hud-dialog=graph]>.hud-git-graph-toolbar{
  flex:none;display:flex;align-items:center;justify-content:flex-start;gap:8px;
  min-width:0;padding:10px 16px 0;box-sizing:border-box
}
[data-hud-dialog=graph] .hud-git-graph{
  border-radius:10px;background:var(--hud-ui-fill);padding:5px 5px 5px 7px
}
[data-hud-dialog=graph] .hud-git-lane{background:var(--hud-ui-active)}
[data-hud-dialog=graph] .hud-git-head{gap:7px;padding-inline:8px;border-radius:6px}
[data-hud-dialog=graph] .hud-git-head[data-open=true]{background:var(--hud-ui-active)}
[data-hud-dialog=graph] .hud-git-subject{font-weight:550}
[data-hud-dialog=graph] .hud-git-date{color:var(--hud-ui-muted);font-variant-numeric:tabular-nums}
[data-hud-dialog=graph] .hud-git-refs{max-width:40%;min-width:0;overflow:hidden}
[data-hud-dialog=graph] :is(.hud-graph-empty,.hud-graph-loading,.hud-graph-error){
  padding:17px 12px;border-radius:8px;background:var(--hud-ui-fill)
}
[data-hud-dialog=graph] .hud-graph-error{overflow-wrap:anywhere}
@media(max-width:480px){
  [data-hud-dialog]>.hud-modal-head,[data-hud-dialog]>.hud-modal-body{padding-inline:10px}
  [data-hud-dialog=graph]>.hud-modal-head>.hud-icon,
  [data-hud-dialog=commit]>.hud-modal-head>.hud-icon,
  [data-hud-dialog=mcp]>.hud-modal-head>.hud-icon,
  [data-hud-dialog=plugins]>.hud-modal-head>.hud-icon{padding:3px}
  [data-hud-dialog=graph] .hud-git-head{gap:4px;padding-inline:4px}
  [data-hud-dialog=graph] .hud-git-date{max-width:30%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
}

/* 提交：提示词面板、暂存状态、消息输入框和提交操作依次排列。 */
[data-hud-dialog=commit]{--hud-dialog-width:520px}
[data-hud-dialog=commit] :is(.hud-commit-note,.hud-commit-actions>button,.hud-commit-prompt-actions>button){font-size:11px}
[data-hud-dialog=commit] :is(.hud-commit-prompt-head,.hud-commit-prompt-input){font-size:11.5px}
[data-hud-dialog=commit] .hud-confirm-body{gap:10px;flex:0 0 auto}
[data-hud-dialog=commit] .hud-commit-prompt{padding:9px 10px;background:var(--hud-ui-fill);border:0;border-radius:8px}
[data-hud-dialog=commit] .hud-commit-note{color:var(--hud-ui-muted);font-weight:550}
[data-hud-dialog=commit] .hud-commit-input{
  min-height:104px;padding:10px 11px;background:var(--hud-ui-fill);border:1px solid transparent;
  border-radius:9px;font:inherit;font-size:13px;line-height:18px;field-sizing:fixed
}
[data-hud-dialog=commit] .hud-commit-input[data-ai-confirming=true]{color:var(--dsw-alias-state-error-primary)}
[data-hud-dialog=commit] .hud-commit-actions{flex-wrap:wrap;border:0;padding-top:3px}
[data-hud-dialog=commit] .hud-commit-actions>button{min-height:32px}
/* 「提交」采用与上下文「压缩」一致的拆分按钮：主按钮 + 分隔线 + 下拉箭头。 */
[data-hud-dialog=commit] .hud-commit-actions>.hud-commit-split{min-height:32px}
[data-hud-dialog=commit] .hud-commit-actions>.hud-commit-split .hud-split-main{
  display:inline-flex;align-items:center;justify-content:center;gap:5px
}
/* 撤销确认：先读影响范围和文件清单，危险确认留在底部。 */
[data-hud-dialog=revert]{--hud-dialog-width:470px}
[data-hud-dialog=revert-selection]{--hud-dialog-width:428px}
:is([data-hud-dialog=revert],[data-hud-dialog=revert-selection])>.hud-modal-head>.hud-icon{
  color:var(--dsw-alias-state-error-primary);
  background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 10%,transparent)
}
:is([data-hud-dialog=revert],[data-hud-dialog=revert-selection])>.hud-modal-body{overflow-y:auto;overscroll-behavior:contain}
:is([data-hud-dialog=revert],[data-hud-dialog=revert-selection]) .hud-confirm-body{gap:9px;flex:0 0 auto}
:is([data-hud-dialog=revert],[data-hud-dialog=revert-selection]) .hud-confirm-note:first-child{
  border-radius:9px;background:var(--hud-ui-fill);padding:10px 11px
}
:is([data-hud-dialog=revert],[data-hud-dialog=revert-selection]) .hud-confirm-note-danger:first-child{
  background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 8%,transparent)
}
:is([data-hud-dialog=revert],[data-hud-dialog=revert-selection]) .hud-confirm-list{
  max-height:min(25vh,220px);padding:5px 10px;gap:2px;border:0;border-radius:9px;
  background:var(--hud-ui-fill);overflow-wrap:anywhere
}
:is([data-hud-dialog=revert],[data-hud-dialog=revert-selection]) .hud-confirm-list>div{padding-block:4px}
:is([data-hud-dialog=revert],[data-hud-dialog=revert-selection]) .hud-confirm-actions{flex-wrap:wrap;border:0;padding-top:3px}
:is([data-hud-dialog=revert],[data-hud-dialog=revert-selection]) .hud-confirm-actions>button{min-height:30px}
[data-hud-dialog=revert-selection] .hud-confirm-note:first-child{
  color:var(--hud-ui-ink);font-size:13px;line-height:20px
}
[data-hud-dialog=revert-selection] .hud-confirm-note-danger:first-child{color:var(--dsw-alias-state-error-primary)}
[data-hud-dialog=revert-selection] .hud-confirm-note+.hud-confirm-note{padding-inline:3px}
[data-hud-dialog=revert-selection] .hud-git-group{margin:2px 0 -3px;padding:0 3px}
[data-hud-dialog=revert-selection] .hud-git-group-count{
  padding:0 6px;border-radius:5px;background:var(--hud-ui-fill);font-variant-numeric:tabular-nums
}
[data-hud-dialog=revert-selection] .hud-confirm-list{color:var(--hud-ui-ink)}
[data-hud-dialog=revert-selection] .hud-confirm-actions{padding-top:2px}

/* MCP / 插件：同一标题结构，启用数与关闭按钮独立对齐。 */
:is([data-hud-module=mcp],[data-hud-module=plugins]) .hud-module-dialog-trigger:hover .hud-module-open-icon,
:is([data-hud-module=mcp],[data-hud-module=plugins]) .hud-module-dialog-trigger:focus-visible .hud-module-open-icon{color:var(--hud-ui-blue)}
.hud-plugin-popup-card .hud-list-dialog-count{
  flex:none;padding:3px 8px;border-radius:6px;background:var(--hud-ui-active);color:var(--hud-ui-blue);
  font-size:12px;font-variant-numeric:tabular-nums
}
/* 插件 / MCP 弹窗正文高度固定：切换标签页不改变弹窗高度，列表在内部滚动。 */
.hud-plugin-popup-card>.hud-modal-body{box-sizing:border-box;height:min(60vh,560px);max-height:min(60vh,560px);overflow:hidden;padding-block:4px 13px;gap:4px}
.hud-plugin-popup-card .hud-dialog-tab-body{flex:1 1 auto;min-height:0;overflow-y:auto;overscroll-behavior:contain;display:flex;flex-direction:column;gap:4px;scrollbar-gutter:stable}
.hud-plugin-popup-card :is(.hud-mcp-row,.hud-plugin-row){
  box-sizing:border-box;min-height:48px;padding:7px 8px;gap:9px;border-radius:8px
}
.hud-plugin-popup-card :is(.hud-mcp-row,.hud-plugin-row):is(:hover,:focus-within){background:var(--hud-ui-fill)}
.hud-plugin-popup-card .hud-mcp-row[data-kind=connector]+.hud-mcp-row[data-kind=server]{margin-top:7px}
.hud-plugin-popup-card .hud-mcp-icon{
  box-sizing:content-box;padding:3px;border-radius:8px;background:var(--hud-ui-fill)
}
.hud-plugin-popup-card .hud-mcp-name{flex-wrap:wrap;gap:3px 6px}
.hud-plugin-popup-card :is(.hud-plugin-name,.hud-mcp-name-text){font-weight:550}
.hud-plugin-popup-card :is(.hud-plugin-version,.hud-mcp-failed){border-radius:5px}
.hud-plugin-popup-card .hud-plugin-version:not([data-update]):not([data-abnormal]){
  background:transparent;padding-inline:0;font-variant-numeric:tabular-nums
}
.hud-plugin-popup-card :is(.hud-mcp-gear,.hud-plugin-update){
  width:28px;height:28px;border-radius:7px;background:transparent
}
.hud-plugin-popup-card :is(.hud-mcp-gear,.hud-plugin-update):hover:not(:disabled){background:var(--hud-ui-fill)}
/* v0.27.2：插件 / MCP 弹窗空态沿用变更文件浮窗空态：居中圆环图标与标题。 */
.hud-plugin-popup-card .hud-dialog-empty{
  flex:1 1 auto;min-width:0;min-height:0;display:flex;box-sizing:border-box;padding:24px 22px
}
.hud-plugin-popup-card .hud-dialog-empty-inner{
  display:flex;flex-direction:column;align-items:center;gap:6px;margin:auto;max-width:100%;text-align:center
}
.hud-plugin-popup-card .hud-dialog-empty-art{
  position:relative;width:72px;height:72px;margin-bottom:8px;display:flex;align-items:center;justify-content:center
}
.hud-plugin-popup-card .hud-dialog-empty-art-ring{
  display:inline-flex;align-items:center;justify-content:center;width:56px;height:56px;border-radius:50%;
  background:color-mix(in srgb,var(--dsw-alias-state-business-primary) 10%,transparent);
  color:var(--dsw-alias-state-business-primary)
}
.hud-plugin-popup-card .hud-dialog-empty-art-ring .hud-icon{color:inherit}
.hud-plugin-popup-card .hud-dialog-empty-art-ring .hud-icon[data-size="24"] svg{width:24px!important;height:24px!important}
.hud-plugin-popup-card .hud-dialog-empty-title{
  font-size:14px;line-height:22px;font-weight:600;color:var(--dsw-alias-label-primary);overflow-wrap:anywhere
}

/* 便笺、待办的清空与覆盖确认：独立说明，次操作与危险确认分开。 */
:is([data-hud-dialog=clear],[data-hud-dialog=overwrite-chat]){--hud-dialog-width:365px}
:is([data-hud-dialog=clear],[data-hud-dialog=overwrite-chat])>.hud-modal-head>.hud-icon{
  color:var(--dsw-alias-state-error-primary);
  background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 11%,transparent)
}
:is([data-hud-dialog=clear],[data-hud-dialog=overwrite-chat])>.hud-modal-body{overflow:auto;overscroll-behavior:contain;gap:12px}
:is([data-hud-dialog=clear],[data-hud-dialog=overwrite-chat]) .hud-confirm-body{flex:none}
:is([data-hud-dialog=clear],[data-hud-dialog=overwrite-chat]) .hud-confirm-note{
  box-sizing:border-box;padding:9px 11px;border-radius:9px;
  background:var(--hud-ui-fill);color:var(--hud-ui-ink);font-size:13px;line-height:20px
}
:is([data-hud-dialog=clear],[data-hud-dialog=overwrite-chat]) .hud-confirm-actions{justify-content:flex-end;flex-wrap:wrap;border:0;padding:0}
:is([data-hud-dialog=clear],[data-hud-dialog=overwrite-chat]) .hud-confirm-actions>button{min-height:32px;font-weight:550}
:is([data-hud-dialog=clear],[data-hud-dialog=overwrite-chat]) .hud-confirm-actions>.hud-btn-danger{
  background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 11%,transparent);border-color:transparent
}
:is([data-hud-dialog=clear],[data-hud-dialog=overwrite-chat]) .hud-confirm-actions>.hud-btn-danger:hover{
  background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 20%,transparent)
}


/* 小范围撤销与覆盖确认的危险按钮使用同一柔和底色。 */
[data-hud-dialog=revert-selection] .hud-confirm-actions>.hud-btn-danger{
  background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 11%,transparent);border-color:transparent;font-weight:550
}
[data-hud-dialog=revert-selection] .hud-confirm-actions>.hud-btn-danger:hover{
  background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 20%,transparent)
}

/* 设置弹窗只调整外框、页签栏和底部操作栏，各页的内容区继续使用原样式。 */
.hud-settings-modal-card{
  --hud-settings-frame-fill:color-mix(in srgb,var(--dsw-alias-label-primary) 3%,var(--hud-surface-bg));
  --hud-settings-tab-fill:color-mix(in srgb,var(--dsw-alias-state-business-primary) 12%,transparent);
  border-radius:15px;box-shadow:0 18px 46px color-mix(in srgb,#000 26%,transparent)
}
.hud-settings-modal-card>.hud-settings-head,.hud-settings-modal-card>.hud-settings-footer{
  background:var(--hud-settings-frame-fill)
}
.hud-settings-modal-card>.hud-settings-head .hud-settings-tabs{
  overflow-x:auto;scrollbar-width:none
}
.hud-settings-modal-card>.hud-settings-head .hud-settings-tab{
  isolation:isolate;position:relative;flex:none;border-bottom-color:transparent;
  border-radius:7px;background:transparent
}
.hud-settings-modal-card>.hud-settings-head .hud-settings-tab::before{
  content:"";position:absolute;z-index:-1;inset:4px 1px;border-radius:8px
}
.hud-settings-modal-card>.hud-settings-head .hud-settings-tab:hover::before{
  background:color-mix(in srgb,var(--dsw-alias-label-primary) 5%,transparent)
}
.hud-settings-modal-card>.hud-settings-head .hud-settings-tab[data-active=true]{
  color:var(--dsw-alias-state-business-primary)
}
.hud-settings-modal-card>.hud-settings-head .hud-settings-tab[data-active=true]::before{
  background:var(--hud-settings-tab-fill)
}
.hud-settings-modal-card>.hud-settings-head .hud-modal-close,
.hud-settings-modal-card>.hud-settings-footer>.hud-settings-btn[data-kind=reset]{
  border-radius:7px;border-color:transparent;background:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,transparent)
}
.hud-settings-modal-card>.hud-settings-head .hud-modal-close:hover,
.hud-settings-modal-card>.hud-settings-footer>.hud-settings-btn[data-kind=reset]:hover:not(:disabled){
  background:color-mix(in srgb,var(--dsw-alias-label-primary) 11%,transparent)
}
.hud-settings-modal-card>.hud-settings-footer>.hud-settings-btn[data-kind=confirm]{border-radius:7px;font-weight:550}
.hud-settings-modal-card>.hud-settings-footer>.hud-settings-btn:focus-visible{
  outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:1px
}

/* v0.27.11：提示词配置二级页面。 */
.hud-settings-prompt-entry{flex:none;white-space:nowrap}
.hud-settings-prompt-page{
  position:absolute;inset:0;z-index:3;display:flex;flex-direction:column;min-width:0;box-sizing:border-box;
  border-radius:15px;background:var(--hud-surface-bg);overflow:hidden
}
.hud-settings-modal-card[data-prompt-editor]{position:relative}
.hud-settings-modal-card[data-prompt-editor]>.hud-settings-head,
.hud-settings-modal-card[data-prompt-editor]>.hud-settings-body,
.hud-settings-modal-card[data-prompt-editor]>.hud-settings-footer{visibility:hidden;pointer-events:none}
.hud-settings-prompt-head{flex:none;padding:0 14px;height:40px;box-sizing:border-box}
.hud-settings-prompt-back{
  flex:none;display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;
  padding:0;border:0;border-radius:7px;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer
}
.hud-settings-prompt-back:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent);color:var(--dsw-alias-label-primary)}
.hud-settings-prompt-back:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:1px}
.hud-settings-prompt-heading{flex:1 1 auto;min-width:0;display:flex;align-items:center;gap:6px}
.hud-settings-prompt-title{
  flex:0 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;
  font-size:13px;line-height:19px;font-weight:600;color:var(--dsw-alias-label-primary)
}
.hud-settings-prompt-badge{
  flex:none;border-radius:999px;padding:0 7px;font-size:10.5px;line-height:16px;
  background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent);color:var(--dsw-alias-label-secondary)
}
.hud-settings-prompt-body{
  flex:1 1 auto;min-height:0;display:flex;flex-direction:column;gap:8px;box-sizing:border-box;
  padding:12px 16px 14px;overflow-y:auto;overscroll-behavior:contain
}
.hud-settings-prompt-hint{margin:0;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}
.hud-settings-prompt-note{font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary);overflow-wrap:anywhere}
.hud-settings-prompt-note[data-kind=error]{color:var(--dsw-alias-state-error-primary)}
.hud-settings-prompt-note[data-kind=warn]{color:var(--dsw-alias-state-warn-primary)}
.hud-settings-prompt-input{
  box-sizing:border-box;flex:1 1 auto;min-height:240px;width:100%;resize:none;padding:10px 12px;
  border:1px solid var(--dsw-alias-border-l2);border-radius:10px;
  background:color-mix(in srgb,var(--dsw-alias-label-primary) 3%,var(--hud-surface-bg));
  color:var(--dsw-alias-label-primary);
  font-family:var(--ds-font-family-code,ui-monospace,'SF Mono','JetBrains Mono','Fira Code',Consolas,'Liberation Mono',Menlo,Courier,'PingFang SC','Microsoft YaHei');
  font-size:12px;line-height:18px;overflow-wrap:anywhere
}
.hud-settings-prompt-input:focus-visible{outline:none;border-color:color-mix(in srgb,var(--dsw-alias-state-business-primary) 55%,transparent);box-shadow:0 0 0 3px color-mix(in srgb,var(--dsw-alias-state-business-primary) 10%,transparent)}
.hud-settings-prompt-input::placeholder{color:var(--dsw-alias-label-tertiary)}
.hud-settings-prompt-input:disabled{opacity:.6}

/* v0.28.1：Git 卡片内提交信息生成模型与思考等级的双下拉。 */
.hud-commit-ai-inline{display:flex;align-items:center;justify-content:flex-end;gap:6px;min-width:0;max-width:100%;flex-wrap:nowrap}
.hud-commit-ai-inline .hud-select{min-width:0}
.hud-commit-ai-model-inline{flex:1 1 auto;min-width:0;max-width:100%}
.hud-commit-ai-effort-inline{flex:0 0 96px;max-width:120px}
.hud-commit-ai-inline .hud-select-trigger{width:100%;max-width:100%}

/* v0.27.11：工作树会话的悬停信息行。 */
.hud-hovercard-worktree{display:flex;align-items:flex-start;gap:6px;min-width:0;max-width:100%}
.hud-hovercard-worktree-icon{display:inline-flex;flex:none;align-items:center;justify-content:center;width:16px;height:16px;color:var(--dsw-alias-label-tertiary)}
.hud-hovercard-worktree-icon .hud-icon{color:inherit}
.hud-hovercard-worktree-body{display:flex;flex-direction:column;gap:2px;min-width:0}
.hud-hovercard-worktree-branch{
  overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-primary);
  font-family:var(--ds-font-family-code,ui-monospace,'SF Mono','JetBrains Mono','Fira Code',Consolas,'Liberation Mono',Menlo,Courier,'PingFang SC','Microsoft YaHei');
  font-size:12px;line-height:16px
}
.hud-hovercard-worktree-note{font-size:12px;line-height:16px;color:var(--dsw-alias-label-tertiary);overflow-wrap:anywhere}
/* v0.28.0：会话、产物、变更与待办悬停框的内容排版（统一行距、图标列与文字列对齐）。 */
.hud-hovercard{row-gap:8px}
.hud-hovercard-title-row{display:flex;align-items:flex-start;gap:6px}
.hud-hovercard-title-text{flex:1 1 auto;min-width:0;font:inherit;color:inherit;overflow-wrap:anywhere}
.hud-hovercard-leading-icon{display:inline-flex;flex:none;align-items:center;justify-content:center;width:16px;height:16px;color:inherit}
.hud-hovercard-leading-icon .hud-icon,.hud-hovercard-leading-icon .hud-official-icon{flex:none;color:inherit}
.hud-hovercard-title-row .hud-hovercard-leading-icon{height:20px;color:var(--dsw-alias-label-tertiary)}
.hud-hovercard-path-row{display:flex;align-items:flex-start;gap:6px;min-width:0;max-width:100%;color:var(--dsw-alias-label-secondary)}
.hud-hovercard-path-row .hud-hovercard-path{flex:1 1 auto;min-width:0}
.hud-hovercard-path-row .hud-hovercard-leading-icon{color:inherit}
.hud-hovercard-preset{gap:6px}
.hud-hovercard-preset-text{flex:1 1 auto;min-width:0;overflow-wrap:anywhere}
.hud-hovercard-time{font-variant-numeric:tabular-nums}

/* v0.28.0：便笺悬停预览卡片（贴边展示，限高可滚动；图片与文字只读）。 */
.hud-info-tip.hud-note-tip{max-height:320px;overflow-y:auto}
.hud-note-tip .hud-note-hovercard{row-gap:8px}
.hud-note-tip-images{display:flex;flex-wrap:nowrap;gap:4px;min-width:0;overflow-x:auto;overflow-y:hidden;overscroll-behavior-x:contain;scrollbar-width:none}
.hud-note-tip-images::-webkit-scrollbar{height:0;display:none}
.hud-note-tip-image{display:block;flex:none;width:16px;height:16px;border:1px solid var(--dsw-alias-border-l2);border-radius:4px;overflow:hidden;background:color-mix(in srgb,var(--dsw-alias-label-primary) 4%,transparent);cursor:default}
.hud-note-tip-image img{display:block;width:100%;height:100%;object-fit:cover;pointer-events:none;user-select:none;cursor:default}
.hud-note-tip-text{font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary);white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-word}
`;
