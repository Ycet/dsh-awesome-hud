		// DSH 内置控件只作为兼容选项获取；缺失时各调用点使用已有的 HUD 控件。
		let primitives = null;
		try { primitives = require("@deepseek-ai/dsh-client-ui-primitives"); } catch { primitives = null; }
		/** 取官方图标组件；缺失时返回 null（不校验类型：memo/forwardRef 组件是对象，React 一样能渲染）。 */
		function officialIcon(name) {
			if (primitives === null || primitives === undefined) return null;
			const component = primitives[name];
			return component === null || component === undefined ? null : component;
		}
