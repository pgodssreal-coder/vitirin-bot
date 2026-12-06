require('dotenv').config();
const {
  Client,
  GatewayIntentBits,
  Events,
  Collection,
  ActivityType,
  ChannelType,
  SlashCommandBuilder,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
  ComponentType,
  AttachmentBuilder,
  MessageFlags,
} = require('discord.js');
const { createCanvas, loadImage } = require('@napi-rs/canvas');

const client = new Client({ intents: [GatewayIntentBits.Guilds] });
client.commands = new Collection();

function temel() {
  return new EmbedBuilder()
    .setColor(0x5865f2)
    .setFooter({
      text: client.user?.username ?? 'Vitrin',
      iconURL: client.user?.displayAvatarURL(),
    })
    .setTimestamp();
}

const basari = (metin) => new EmbedBuilder().setColor(0x2ecc71).setDescription(`✅ ${metin}`);
const hata = (metin) => new EmbedBuilder().setColor(0xe74c3c).setDescription(`❌ ${metin}`);

const BIRIMLER = { s: 1, d: 60, dk: 60, m: 60, sa: 3600, h: 3600, g: 86400 };

function sureCoz(metin) {
  const eslesme = [...metin.toLowerCase().matchAll(/(\d+)\s*(dk|sa|s|d|m|h|g)/g)];
  if (!eslesme.length) return null;
  let toplam = 0;
  for (const [, sayi, birim] of eslesme) toplam += Number(sayi) * BIRIMLER[birim];
  return toplam * 1000;
}

const unix = (tarih) => Math.floor(new Date(tarih).getTime() / 1000);

function yuvarlakDikdortgen(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function metniSigdir(ctx, metin, maxGenislik) {
  let t = metin;
  while (ctx.measureText(t).width > maxGenislik && t.length > 1) t = t.slice(0, -1);
  return t === metin ? t : t.slice(0, -1) + '…';
}

client.commands.set('ping', {
  data: new SlashCommandBuilder().setName('ping').setDescription('Botun gecikme değerlerini gösterir.'),
  async execute(interaction) {
    const gonderilen = await interaction.reply({ content: 'Ölçülüyor...', withResponse: true });
    const mesaj = gonderilen.resource.message;
    const gidisGelis = mesaj.createdTimestamp - interaction.createdTimestamp;

    const embed = temel()
      .setTitle('🏓 Gecikme')
      .addFields(
        { name: 'Mesaj', value: `\`${gidisGelis} ms\``, inline: true },
        { name: 'API', value: `\`${Math.round(client.ws.ping)} ms\``, inline: true },
      );
    await interaction.editReply({ content: '', embeds: [embed] });
  },
});

client.commands.set('avatar', {
  data: new SlashCommandBuilder()
    .setName('avatar')
    .setDescription('Bir kullanıcının avatarını ve bannerını büyük gösterir.')
    .addUserOption((o) => o.setName('kullanici').setDescription('Kimin avatarı?')),
  async execute(interaction) {
    const hedef = interaction.options.getUser('kullanici') ?? interaction.user;
    const tam = await hedef.fetch(true);
    const avatar = tam.displayAvatarURL({ size: 1024, extension: 'png' });
    const banner = tam.bannerURL({ size: 1024 });

    const embed = temel()
      .setAuthor({ name: tam.username, iconURL: tam.displayAvatarURL() })
      .setTitle('Avatar')
      .setImage(avatar);

    const satir = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setLabel('Avatarı aç').setStyle(ButtonStyle.Link).setURL(avatar),
    );
    if (banner) {
      satir.addComponents(new ButtonBuilder().setLabel('Banner').setStyle(ButtonStyle.Link).setURL(banner));
    }

    await interaction.reply({ embeds: [embed], components: [satir] });
  },
});

client.commands.set('kullanici', {
  data: new SlashCommandBuilder()
    .setName('kullanici')
    .setDescription('Bir kullanıcı hakkında detaylı bilgi verir.')
    .addUserOption((o) => o.setName('kullanici').setDescription('Kimi inceleyelim?')),
  async execute(interaction) {
    const user = interaction.options.getUser('kullanici') ?? interaction.user;
    const uye = interaction.options.getMember('kullanici') ?? interaction.member;

    const embed = temel()
      .setAuthor({ name: user.username, iconURL: user.displayAvatarURL() })
      .setThumbnail(user.displayAvatarURL({ size: 256 }))
      .addFields(
        { name: 'Kimlik', value: `\`${user.id}\``, inline: true },
        { name: 'Hesap', value: user.bot ? '🤖 Bot' : '👤 Kullanıcı', inline: true },
        { name: 'Hesap açılışı', value: `<t:${unix(user.createdAt)}:D>\n(<t:${unix(user.createdAt)}:R>)` },
      );

    if (uye && uye.joinedAt) {
      const roller = uye.roles.cache
        .filter((r) => r.id !== interaction.guild.id)
        .sort((a, b) => b.position - a.position)
        .map((r) => r.toString());

      embed.addFields(
        { name: 'Sunucuya katılım', value: `<t:${unix(uye.joinedAt)}:D>\n(<t:${unix(uye.joinedAt)}:R>)` },
        {
          name: `Roller (${roller.length})`,
          value: roller.length
            ? roller.slice(0, 10).join(' ') + (roller.length > 10 ? ` +${roller.length - 10}` : '')
            : 'Rol yok',
        },
      );
      if (uye.displayHexColor !== '#000000') embed.setColor(uye.displayColor);
    }

    await interaction.reply({ embeds: [embed] });
  },
});

client.commands.set('sunucu', {
  data: new SlashCommandBuilder().setName('sunucu').setDescription('Sunucunun istatistiklerini gösterir.'),
  async execute(interaction) {
    const g = interaction.guild;
    const sahip = await g.fetchOwner().catch(() => null);
    const kanallar = g.channels.cache;

    const yazi = kanallar.filter((c) => c.type === ChannelType.GuildText).size;
    const ses = kanallar.filter((c) => c.type === ChannelType.GuildVoice).size;
    const kategori = kanallar.filter((c) => c.type === ChannelType.GuildCategory).size;

    const embed = temel()
      .setTitle(g.name)
      .setThumbnail(g.iconURL({ size: 256 }))
      .setDescription(g.description ?? null)
      .addFields(
        { name: '👑 Sahip', value: sahip ? sahip.toString() : 'Bilinmiyor', inline: true },
        { name: '👥 Üye', value: `${g.memberCount}`, inline: true },
        { name: '🎭 Rol', value: `${g.roles.cache.size - 1}`, inline: true },
        { name: '💬 Kanallar', value: `Yazı: ${yazi}\nSes: ${ses}\nKategori: ${kategori}`, inline: true },
        { name: '😀 Emoji', value: `${g.emojis.cache.size}`, inline: true },
        { name: '🚀 Boost', value: `Seviye ${g.premiumTier} (${g.premiumSubscriptionCount ?? 0})`, inline: true },
        { name: '📅 Kuruluş', value: `<t:${unix(g.createdAt)}:D> (<t:${unix(g.createdAt)}:R>)` },
      );

    if (g.bannerURL()) embed.setImage(g.bannerURL({ size: 1024 }));
    await interaction.reply({ embeds: [embed] });
  },
});

client.commands.set('profil', {
  data: new SlashCommandBuilder()
    .setName('profil')
    .setDescription('Sunucudaki profilini görsel bir kart olarak oluşturur.')
    .addUserOption((o) => o.setName('kullanici').setDescription('Kimin kartı?')),
  async execute(interaction) {
    await interaction.deferReply();

    const user = interaction.options.getUser('kullanici') ?? interaction.user;
    const uye = interaction.options.getMember('kullanici') ?? interaction.member;

    const W = 900;
    const H = 300;
    const canvas = createCanvas(W, H);
    const ctx = canvas.getContext('2d');

    const grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, '#1e1f2e');
    grad.addColorStop(1, '#3b3f6b');
    ctx.fillStyle = grad;
    yuvarlakDikdortgen(ctx, 0, 0, W, H, 28);
    ctx.fill();

    ctx.globalAlpha = 0.08;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(W - 80, 60, 140, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(W - 220, H + 20, 110, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    yuvarlakDikdortgen(ctx, 24, 24, W - 48, H - 48, 22);
    ctx.fill();

    const avatar = await loadImage(user.displayAvatarURL({ extension: 'png', size: 256 }));
    const ax = 60;
    const ay = 60;
    const as = 180;

    ctx.save();
    ctx.beginPath();
    ctx.arc(ax + as / 2, ay + as / 2, as / 2, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();
    ctx.drawImage(avatar, ax, ay, as, as);
    ctx.restore();

    ctx.lineWidth = 6;
    ctx.strokeStyle = uye?.displayHexColor && uye.displayHexColor !== '#000000' ? uye.displayHexColor : '#5865f2';
    ctx.beginPath();
    ctx.arc(ax + as / 2, ay + as / 2, as / 2 + 3, 0, Math.PI * 2);
    ctx.stroke();

    const tx = 280;
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 44px sans-serif';
    ctx.fillText(metniSigdir(ctx, uye?.displayName ?? user.username, W - tx - 60), tx, 115);

    ctx.fillStyle = '#a5a8c9';
    ctx.font = '24px sans-serif';
    ctx.fillText(`@${user.username}`, tx, 152);

    const kutu = (x, baslik, deger) => {
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      yuvarlakDikdortgen(ctx, x, 180, 190, 80, 16);
      ctx.fill();
      ctx.fillStyle = '#8b8fb8';
      ctx.font = '16px sans-serif';
      ctx.fillText(baslik, x + 18, 208);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 22px sans-serif';
      ctx.fillText(deger, x + 18, 244);
    };

    const tarih = (d) => d.toLocaleDateString('tr-TR', { day: '2-digit', month: 'short', year: 'numeric' });
    kutu(tx, 'HESAP', tarih(user.createdAt));
    kutu(tx + 205, 'KATILIM', uye?.joinedAt ? tarih(uye.joinedAt) : '—');
    kutu(tx + 410, 'ROL', `${uye ? uye.roles.cache.size - 1 : 0}`);

    const ek = new AttachmentBuilder(await canvas.encode('png'), { name: `profil-${user.id}.png` });
    await interaction.editReply({ files: [ek] });
  },
});

const HARFLER = ['A', 'B', 'C', 'D'];
const cubuk = (oran, uzunluk = 12) => {
  const dolu = Math.round(oran * uzunluk);
  return '█'.repeat(dolu) + '░'.repeat(uzunluk - dolu);
};

client.commands.set('anket', {
  data: new SlashCommandBuilder()
    .setName('anket')
    .setDescription('Butonlu, canlı sonuç gösteren bir anket başlatır.')
    .addStringOption((o) => o.setName('soru').setDescription('Anket sorusu').setRequired(true).setMaxLength(200))
    .addStringOption((o) => o.setName('secenek1').setDescription('1. seçenek').setRequired(true).setMaxLength(60))
    .addStringOption((o) => o.setName('secenek2').setDescription('2. seçenek').setRequired(true).setMaxLength(60))
    .addStringOption((o) => o.setName('secenek3').setDescription('3. seçenek').setMaxLength(60))
    .addStringOption((o) => o.setName('secenek4').setDescription('4. seçenek').setMaxLength(60))
    .addStringOption((o) => o.setName('sure').setDescription('Süre. Örn: 10dk, 2sa, 1g (varsayılan 1sa)')),
  async execute(interaction) {
    const soru = interaction.options.getString('soru');
    const secenekler = [1, 2, 3, 4].map((n) => interaction.options.getString(`secenek${n}`)).filter(Boolean);

    const sureMs = sureCoz(interaction.options.getString('sure') ?? '1sa');
    if (!sureMs || sureMs < 10_000 || sureMs > 7 * 86_400_000) {
      return interaction.reply({
        content: 'Süre 10 saniye ile 7 gün arasında olmalı. Örnek: `30dk`, `2sa`, `1g`.',
        flags: MessageFlags.Ephemeral,
      });
    }

    const bitis = Date.now() + sureMs;
    const oylar = new Map();

    const embedOlustur = (bitti = false) => {
      const toplam = oylar.size;
      const sayilar = secenekler.map((_, i) => [...oylar.values()].filter((v) => v === i).length);
      const enYuksek = Math.max(...sayilar);

      const satirlar = secenekler.map((s, i) => {
        const oran = toplam ? sayilar[i] / toplam : 0;
        const kazanan = bitti && toplam && sayilar[i] === enYuksek ? ' 👑' : '';
        return `**${HARFLER[i]}) ${s}**${kazanan}\n\`${cubuk(oran)}\` ${Math.round(oran * 100)}% · ${sayilar[i]} oy`;
      });

      return temel()
        .setTitle(`📊 ${soru}`)
        .setDescription(satirlar.join('\n\n'))
        .addFields({
          name: bitti ? 'Durum' : 'Bitiş',
          value: bitti ? `Sona erdi · Toplam ${toplam} oy` : `<t:${unix(bitis)}:R> · Toplam ${toplam} oy`,
        })
        .setAuthor({
          name: `${interaction.user.username} başlattı`,
          iconURL: interaction.user.displayAvatarURL(),
        });
    };

    const butonlar = (kapali = false) =>
      new ActionRowBuilder().addComponents(
        secenekler.map((_, i) =>
          new ButtonBuilder()
            .setCustomId(`anket_${i}`)
            .setLabel(HARFLER[i])
            .setStyle(ButtonStyle.Secondary)
            .setDisabled(kapali),
        ),
      );

    const yanit = await interaction.reply({
      embeds: [embedOlustur()],
      components: [butonlar()],
      withResponse: true,
    });
    const mesaj = yanit.resource.message;
    const collector = mesaj.createMessageComponentCollector({ time: sureMs });

    collector.on('collect', async (i) => {
      const secim = Number(i.customId.split('_')[1]);
      const onceki = oylar.get(i.user.id);

      let bilgi;
      if (onceki === secim) {
        oylar.delete(i.user.id);
        bilgi = 'Oyun geri çekildi.';
      } else {
        oylar.set(i.user.id, secim);
        bilgi =
          onceki === undefined
            ? `**${secenekler[secim]}** seçeneğine oy verdin.`
            : `Oyun **${secenekler[secim]}** olarak değiştirildi.`;
      }

      await i.update({ embeds: [embedOlustur()] });
      await i.followUp({ content: bilgi, flags: MessageFlags.Ephemeral }).catch(() => {});
    });

    collector.on('end', async () => {
      await mesaj.edit({ embeds: [embedOlustur(true)], components: [butonlar(true)] }).catch(() => {});
    });
  },
});

client.commands.set('hatirlat', {
  data: new SlashCommandBuilder()
    .setName('hatirlat')
    .setDescription('Belirlediğin süre sonunda sana hatırlatma yapar.')
    .addStringOption((o) => o.setName('sure').setDescription('Örn: 15dk, 2sa, 1sa30dk').setRequired(true))
    .addStringOption((o) => o.setName('not').setDescription('Neyi hatırlatayım?').setRequired(true).setMaxLength(300)),
  async execute(interaction) {
    const ms = sureCoz(interaction.options.getString('sure'));
    const not = interaction.options.getString('not');

    if (!ms || ms < 5000) {
      return interaction.reply({
        embeds: [hata('Geçerli bir süre gir. Örnek: `15dk`, `2sa`, `1sa30dk`.')],
        flags: MessageFlags.Ephemeral,
      });
    }
    if (ms > 24 * 3600 * 1000) {
      return interaction.reply({
        embeds: [hata('En fazla 24 saatlik hatırlatma kurabilirsin.')],
        flags: MessageFlags.Ephemeral,
      });
    }

    const zaman = Date.now() + ms;
    await interaction.reply({
      embeds: [basari(`Tamam! <t:${unix(zaman)}:R> sana hatırlatacağım.`)],
      flags: MessageFlags.Ephemeral,
    });

    setTimeout(async () => {
      const embed = temel()
        .setTitle('⏰ Hatırlatma')
        .setDescription(not)
        .addFields({ name: 'Kurulum', value: `<t:${unix(Date.now() - ms)}:R>` });

      try {
        await interaction.user.send({ embeds: [embed] });
      } catch {
        await interaction.channel?.send({ content: `${interaction.user}`, embeds: [embed] }).catch(() => {});
      }
    }, ms);
  },
});

const KATEGORILER = {
  ana: {
    etiket: 'Genel',
    emoji: '🏠',
    aciklama: 'Botun genel komutları',
    komutlar: [
      ['/ping', 'Gecikme değerlerini gösterir'],
      ['/yardim', 'Bu menüyü açar'],
    ],
  },
  bilgi: {
    etiket: 'Bilgi',
    emoji: '🔎',
    aciklama: 'Kullanıcı ve sunucu bilgileri',
    komutlar: [
      ['/kullanici', 'Detaylı kullanıcı bilgisi'],
      ['/sunucu', 'Sunucu istatistikleri'],
      ['/avatar', 'Avatar ve banner görüntüleme'],
    ],
  },
  gorsel: {
    etiket: 'Görsel',
    emoji: '🎨',
    aciklama: 'Görsel çıktı üreten komutlar',
    komutlar: [['/profil', 'Kişiye özel profil kartı oluşturur']],
  },
  arac: {
    etiket: 'Araçlar',
    emoji: '🧰',
    aciklama: 'Günlük işlerde işe yarayanlar',
    komutlar: [
      ['/anket', 'Canlı sonuçlu butonlu anket'],
      ['/hatirlat', 'Zamanlı hatırlatıcı'],
    ],
  },
};

const kategoriEmbed = (anahtar) => {
  const k = KATEGORILER[anahtar];
  return temel()
    .setTitle(`${k.emoji} ${k.etiket}`)
    .setDescription(k.komutlar.map(([ad, ac]) => `**${ad}**\n└ ${ac}`).join('\n\n'));
};

client.commands.set('yardim', {
  data: new SlashCommandBuilder().setName('yardim').setDescription('Komut listesini kategorilere ayrılmış şekilde gösterir.'),
  async execute(interaction) {
    const menu = new StringSelectMenuBuilder()
      .setCustomId('yardim_menu')
      .setPlaceholder('Bir kategori seç')
      .addOptions(
        Object.entries(KATEGORILER).map(([deger, k]) => ({
          label: k.etiket,
          description: k.aciklama,
          emoji: k.emoji,
          value: deger,
        })),
      );

    const yanit = await interaction.reply({
      embeds: [kategoriEmbed('ana')],
      components: [new ActionRowBuilder().addComponents(menu)],
      withResponse: true,
    });
    const mesaj = yanit.resource.message;

    const collector = mesaj.createMessageComponentCollector({
      componentType: ComponentType.StringSelect,
      time: 120_000,
    });

    collector.on('collect', async (i) => {
      if (i.user.id !== interaction.user.id) {
        return i.reply({
          content: 'Bu menü sana ait değil. Kendi menünü `/yardim` ile açabilirsin.',
          flags: MessageFlags.Ephemeral,
        });
      }
      await i.update({ embeds: [kategoriEmbed(i.values[0])] });
    });

    collector.on('end', () => {
      menu.setDisabled(true);
      mesaj.edit({ components: [new ActionRowBuilder().addComponents(menu)] }).catch(() => {});
    });
  },
});

client.once(Events.ClientReady, async (c) => {
  console.log(`[HAZIR] ${c.user.tag} olarak giriş yapıldı. ${c.guilds.cache.size} sunucu.`);

  try {
    const liste = [...client.commands.values()].map((k) => k.data.toJSON());
    if (process.env.GUILD_ID) {
      await c.application.commands.set(liste, process.env.GUILD_ID);
      console.log(`[KOMUT] ${liste.length} komut sunucuya yüklendi.`);
    } else {
      await c.application.commands.set(liste);
      console.log(`[KOMUT] ${liste.length} komut global olarak yüklendi.`);
    }
  } catch (err) {
    console.error('[KOMUT] Yükleme hatası:', err);
  }

  const durumlar = [
    { ad: '/yardim', tur: 'Listening' },
    { ad: 'topluluğu', tur: 'Watching' },
  ];
  let sira = 0;
  const guncelle = () => {
    const d = durumlar[sira % durumlar.length];
    c.user.setActivity(d.ad, { type: ActivityType[d.tur] });
    sira++;
  };
  guncelle();
  setInterval(guncelle, 30_000);
});

client.on(Events.InteractionCreate, async (interaction) => {
  if (!interaction.isChatInputCommand()) return;

  const komut = client.commands.get(interaction.commandName);
  if (!komut) return;

  try {
    await komut.execute(interaction);
  } catch (err) {
    console.error(`[HATA] /${interaction.commandName}:`, err);
    const payload = {
      embeds: [hata('Komut çalışırken bir sorun oluştu. Lütfen biraz sonra tekrar dene.')],
      flags: MessageFlags.Ephemeral,
    };
    if (interaction.replied || interaction.deferred) await interaction.followUp(payload).catch(() => {});
    else await interaction.reply(payload).catch(() => {});
  }
});

process.on('unhandledRejection', (err) => console.error('[YAKALANMAMIŞ]', err));

client.login(process.env.TOKEN);
