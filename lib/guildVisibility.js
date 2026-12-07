export function filterBotGuildsForUser(botGuilds, discordGuilds) {
  const manageableById = new Map(
    (Array.isArray(discordGuilds) ? discordGuilds : [])
      .filter((guild) => guild && guild.canManage)
      .map((guild) => [String(guild.id), guild])
  );

  return (Array.isArray(botGuilds) ? botGuilds : [])
    .filter((guild) => guild && manageableById.has(String(guild.id)))
    .map((guild) => {
      const access = manageableById.get(String(guild.id));
      return {
        id: String(guild.id),
        name: guild.name || access.name || "Unknown Server",
        icon: guild.icon || null,
        owner: Boolean(access.owner),
        accessLevel: access.accessLevel,
        approximate_member_count: Number(
          guild.memberCount || guild.approximate_member_count || 0
        ),
        approximate_presence_count: Number(guild.approximate_presence_count || 0),
      };
    });
}
