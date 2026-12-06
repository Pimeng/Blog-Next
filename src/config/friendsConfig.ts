import type { FriendLink, FriendsPageConfig } from "../types/config";

// 可以在src/content/spec/friends.md中编写友链页面下方的自定义内容

// 友链页面配置
export const friendsPageConfig: FriendsPageConfig = {
	// 页面标题，如果留空则使用 i18n 中的翻译
	title: "",

	// 页面描述文本，如果留空则使用 i18n 中的翻译
	description: "",

	// 是否显示底部自定义内容（friends.mdx 中的内容）
	showCustomContent: true,

	// 是否显示评论区，需要先在commentConfig.ts启用评论系统
	showComment: false,

	// 是否开启随机排序配置，如果开启，就会忽略权重，构建时进行一次随机排序
	randomizeSort: true,
};

// 友链配置
export const friendsConfig: FriendLink[] = [
  {
    title: "夏夜流萤",
    imgurl: "https://weavatar.com/avatar/d252655d40d6874417a720bad0a6c5f77f8f6a1fd2f882f8f338402dc37e4190?s=640",
    desc: "飞萤之火自无梦的长夜亮起，绽放在终竟的明天。",
    siteurl: "//blog.cuteleaf.cn",
    tags: ["Blog"],
    weight: 99,
    enabled: true,
  },
  {
    title: "Dmocken 的 Phira下载站",
    imgurl: "https://q1.qlogo.cn/g?b=qq&nk=3347510139&s=640",
    desc: "Phira/Phira-MP 下载站",
    siteurl: "//phira.dmocken.top",
    tags: ["Download"],
    weight: 98,
    enabled: true,
  },
  {
    title: "Chongxi の咖啡屋",
    imgurl: "https://xice.cx/images/14.webp",
    desc: "Lose yourself to find yourself",
    siteurl: "//xice.cx",
    tags: ["Blog"],
    weight: 97,
    enabled: true,
  },
  {
    title: "chuzouX Blog",
    imgurl: "https://q2.qlogo.cn/headimg_dl?dst_uin=3451860760&spec=0",
    desc: "技术分享与实践",
    siteurl: "//chuzoux.top",
    tags: ["Blog"],
    weight: 96,
    enabled: true,
  },
  {
    title: "星晨伴月的个人博客",
    imgurl: "https://q1.qlogo.cn/g?b=qq&nk=7618557&s=640",
    desc: "飞萤扑火，向死而生",
    siteurl: "//xcby.top",
    tags: ["Blog"],
    weight: 95,
    enabled: true,
  },
  {
    title: "HINS's Blog",
    imgurl: "https://avatars.githubusercontent.com/u/105108428?v=4",
    desc: "HINS的温馨小猫窝",
    siteurl: "//blog.hinswu.top",
    tags: ["Blog"],
    weight: 94,
    enabled: true,
  },
  {
    title: "雨核の博客",
    imgurl: "https://q1.qlogo.cn/g?b=qq&nk=105823395&s=640",
    desc: "这里是雨核的博客",
    siteurl: "//blog.baka86.love",
    tags: ["Blog"],
    weight: 93,
    enabled: true,
  },
  {
    title: "任渊の博客",
    imgurl: "https://q1.qlogo.cn/g?b=qq&nk=3328812784&s=640",
    desc: "神秘",
    siteurl: "//blog.rymc.top",
    tags: ["Blog"],
    weight: 92,
    enabled: true,
  },
  {
    title: "弦塔",
    imgurl: "https://blog.xtower.site/assets/images/avatar.webp",
    desc: "「如何？为你描绘的这个世界？」",
    siteurl: "//blog.xtower.site",
    tags: ["Blog"],
    weight: 92,
    enabled: true,
  },
  {
    title: "熙の主页",
    imgurl: "https://lxya.net/api/images/0b2e4f30-1281-4652-af42-968a755d7335",
    desc: "风带来种子，时间使之发芽",
    siteurl: "//lxya.net",
    tags: ["Homepage"],
    weight: 91,
    enabled: true,
  },
  {
    title: "XME Notes Library",
    imgurl: "https://image.179.life/images/avatar.png",
    desc: "xzadudu179 的小窝",
    siteurl: "//blog.xzadudu179.top",
    tags: ["Blog"],
    weight: 90,
    enabled: true,
  },
  {
    title: "户山兔兔の小窝",
    imgurl: "https://danieltoyama.fun/img/logo.svg",
    desc: "一般路过普通兔子",
    siteurl: "//danieltoyama.fun",
    tags: ["Blog"],
    weight: 89,
    enabled: true,
  },
  {
    title: "术无的个人博客",
    imgurl: "https://nishuwu.vip/_astro/demo-avatar.yQfSQiDt_Z2oAUhh.webp",
    desc: "嗷呜～",
    siteurl: "//www.nishuwu.vip",
    tags: ["Blog"],
    weight: 88,
    enabled: true,
  },
  {
    title: "Inverted World.",
    imgurl: "https://invtwd.25nightcord.icu/logo.jpg",
    desc: "Can you still hear the song of the cosmos?",
    siteurl: "//invtwd.25nightcord.icu",
    tags: ["Blog"],
    weight: 87,
    enabled: true,
  },
  {
    title: "霜降の幻想乡",
    imgurl: "https://touhourail.top/static/images/favicon.ico",
    desc: "Touhou Railway Ticket System，是面向幻想乡的铁路售票系统",
    siteurl: "//frost-awa.dynv6.net",
    tags: ["System"],
    weight: 86,
    enabled: true,
  },
  {
    title: "MalNEW's Blog",
    imgurl: "https://q1.qlogo.cn/g?b=qq&nk=1032173768&s=640",
    desc: "A lazy person blog",
    siteurl: "//malnew.github.io",
    tags: ["Blog"],
    weight: 85,
    enabled: true,
  },
  {
    title: "艾克の个人主页",
    imgurl: "https://q1.qlogo.cn/g?b=qq&nk=195162914&s=640",
    desc: "艾克的个人页",
    siteurl: "//aike.25nightcord.icu/",
    tags: ["Homepage"],
    weight: 84,
    enabled: true,
  },
  {
    title: "XiGua",
    imgurl: "https://home.dyxiguajun.dpdns.org/homepage-assets/xigua-portrait-B1LPHtPD.webp",
    desc: "西瓜的正在不断拓展的小站",
    siteurl: "//home.dyxiguajun.dpdns.org",
    tags: ["Homepage"],
    weight: 0,
    enabled: true,
  }
  // {
  //   title: "",
  //   imgurl: "",
  //   desc: "",
  //   siteurl: "//",
  //   tags: [""],
  //   weight: 0,
  //   enabled: true,
  // }
];

// 获取启用的友链并进行排序
export const getEnabledFriends = (): FriendLink[] => {
	const friends = friendsConfig.filter((friend) => friend.enabled);

	if (friendsPageConfig.randomizeSort) {
		return friends.sort(() => Math.random() - 0.5);
	}

	return friends.sort((a, b) => b.weight - a.weight);
};
