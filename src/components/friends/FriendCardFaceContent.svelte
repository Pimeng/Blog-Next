<script lang="ts">
	import { formatHost, getTitleFontEm } from "./helpers";
	import type { StarFriend } from "./types";

	export let friend: StarFriend;
	export let heading = false;
	export let lazy = true;
	export let hasFooterAction = false;
</script>

<div class="star-3d-grid-bg" aria-hidden="true"></div>
<span class="star-corner tl" aria-hidden="true"></span>
<span class="star-corner tr" aria-hidden="true"></span>
<span class="star-corner bl" aria-hidden="true"></span>

<div class="star-card-body">
	<div class="star-card-avatar">
		<img
			src={friend.imgurl}
			alt={friend.title}
			loading={lazy ? "lazy" : undefined}
			decoding={lazy ? "async" : undefined}
			draggable="false"
			class="w-full h-full object-cover pointer-events-none"
		/>
	</div>
	<div class="min-w-0 flex-1">
		{#if heading}
			<h2
				class="star-card-title line-clamp-2"
				style="font-size: {getTitleFontEm(friend.title)}em;"
			>
				{friend.title}
			</h2>
		{:else}
			<div
				class="star-card-title line-clamp-2"
				style="font-size: {getTitleFontEm(friend.title)}em;"
			>
				{friend.title}
			</div>
		{/if}
	</div>
</div>

<div class="star-card-footer">
	<div class="min-w-0 flex-1">
		<div class="star-card-url-label">站点地址</div>
		<div class="star-card-url truncate">
			{formatHost(friend.siteurl)}
		</div>
	</div>
	{#if hasFooterAction}
		<slot name="footer-right" />
	{:else if friend.tags && friend.tags.length > 0}
		<div class="star-card-tags star-card-tags-end">
			{#each friend.tags as tag}
				<span class="star-card-tag">{tag}</span>
			{/each}
		</div>
	{/if}
</div>
