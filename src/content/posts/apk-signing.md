---
title: 聊聊 APK 签名，验签通过了怎么还不让更新？
published: 2026-12-30
category: 教程
tags: [Android, APK, 签名, ADB, Shizuku]
description: 同一个 APK，第一次提示签名不一致，第二次却装上了。用一杯“三分糖去冰”的奶茶，试试 Android 到底认哪张证书。
draft: false
---

> [!NOTE] 前排提醒
> 本篇由 AI 根据我和 ChatGPT 的讨论整理撰写，文中的安装结果和权限授予情况在 Android 14 模拟器上跑过。

起初我就想知道一件事，手机上已经装了 A 签名的 APP，手头有个 B 签名的新版，**能不能不卸载，直接覆盖上去？**

同一个包名，两套互不相关的签名，正常更新会被系统拦下来。那假如这次想办法装上去了，下次再拿 B 签名的包来更新，还会不会提示签名不一致？

结果拿同一个 `3-b.apk` 试了两次，第一次给我报签名冲突，第二次居然装上了。中间没卸载，没开核心破解，甚至连这个 APK 都没重新打包。

## 0x00 先点杯奶茶

既然博客叫茶馆，那就搓个叫 `TeaHouse` 的 APP 好了（

包名 `com.example.teahouse`，整个 APP 连个界面都没有。用 Android SDK Build Tools 36.0.0 打了几个包，文件名前面的数字是 `versionCode`，后面的 `a`、`b` 代表两套独立生成的签名密钥。为了方便看效果，两张证书的名字我还特地都填了 `CN=TeaHouse`。

先装上第一版，在它的私有目录里留个订单。

```powershell
adb install 1-a.apk
adb shell "run-as com.example.teahouse sh -c 'echo 三分糖去冰 > order.txt'"
```

这里能用 `run-as` 是因为测试包开了 `debuggable`。平时从应用商店下的 APP 一般没法这么读写。

接下来把第二版的**同一份未签名 APK** 分别用 A 和 B 签一遍，先装 B。

```text
> adb install -r 2-b.apk
Failure [INSTALL_FAILED_UPDATE_INCOMPATIBLE:
Existing package com.example.teahouse signatures do not match newer version; ignoring!]

> adb install -r 2-a.apk
Success

> adb shell run-as com.example.teahouse cat order.txt
三分糖去冰
```

到这里倒是符合预期。怪就怪在，把 `2-b.apk` 单独扔给 Android 官方的 [apksigner](https://developer.android.com/tools/apksigner) 检查，第一行赫然写着 `Verifies`，后面 v2、v3 也全是 `true`。

那它到底验了个啥？

## 0x01 你说的“签名”，是哪一串？

Windows 下把 Android SDK 的 `build-tools\36.0.0` 加进 `PATH`，在 APK 所在目录打开 PowerShell，版本号按自己装的改。

```powershell
Get-FileHash .\2-b.apk -Algorithm SHA256
apksigner verify --verbose --print-certs .\2-b.apk
```

光是 SHA-256 就能找出来三串。SHA-256 可以把一份数据算成固定长度的摘要，关键得看你拿什么去算。下面截取这次实测结果的前 12 位方便对比，自己核对的时候记得看完整的 64 位十六进制数。

| 文件 | 整个 APK | 签名证书 | 公钥 |
| --- | --- | --- | --- |
| `1-a.apk` | `93e2f8e0532a` | `00d3f12f6ff8` | `5f7103f77d32` |
| `2-a.apk` | `8d01efa5e301` | `00d3f12f6ff8` | `5f7103f77d32` |
| `2-b.apk` | `ebccb03c8a5d` | `788312f802e4` | `7a016911e84c` |

“整个 APK”那列是 `Get-FileHash` 算出来的。比如作者在下载页放了个 SHA-256，想看看自己下回来的文件跟他发的是不是同一份，就对这个。

平时说两个版本“签名一样”，看的是中间那列，也就是 **`Signer #1 certificate SHA-256 digest`**。第一版升到第二版，文件变了，签这两个包用的证书没变。

那后面的 `public key SHA-256 digest` 呢？这行只算公钥。证书里除了公钥，还装着名字、序列号、有效期之类的信息，拿整张证书去算当然又是另一串。

至于数字签名本身，上面三列里压根就没有它（

拿现在常见的 v2、v3 签名来说，打包时，签名工具会用**私钥**给一份包含 APK 内容摘要的数据签名。安装时，手机用证书里的**公钥**验证签名，再自己算一遍受保护内容的摘要，看能不能对上。换个图标，原来的签名就过不了这一关了。拿自己的密钥重新签一遍，新包又能通过验签了。

Android [允许开发者自己签发证书](https://developer.android.com/guide/topics/permissions/defining)。还记得开头两个一模一样的 `CN=TeaHouse` 吗？名字随便填，证书指纹却完全不同。第一次从网上下个包，光看见 `Verifies` 可不能断定它就是原作者发的，得有个可信来源公布的指纹或原版包拿来对照。

但这时候，手机上还有个旧版。

假如我随便写个 APP，把包名填成你手机上那个记账软件的包名，版本号填个 `114514`，自己签一下就能覆盖安装，那更新完打开数据库，你昨天买奶茶花了多少钱我都知道了。

所以 [Android 在更新时](https://developer.android.com/google/play/app-updates) 还要拿新包的签名身份跟已安装的版本比。`apksigner verify` 在电脑上只拿到了 `2-b.apk`，它上哪知道我模拟器里装了个 A 啊……

## 0x02 同一个 APK，第二次怎么就装上了？

再打个第三版。这次除了单独用 B 签的 `3-b.apk`，还让 A 的私钥给包含 B 证书的轮换记录签了个名，做了份 `A → B` 的 **[密钥轮换证明（Proof-of-Rotation）](https://source.android.com/docs/security/features/apksigning/v3)**。

说人话就是，A 亲自签字，说以后这活交给 B 干。假如以后 B 又交给 C，新版带着完整的 `A → B → C` 证明，系统支持、相应的信任也保留着，停在 A 的用户就可以直接更新到 C，不用满世界找 B 的安装包。

这份证明还能设置具体信任哪些能力。我拿同一个第三版做了两份轮换包，唯一调整的选项是 `--set-installed-data`，看系统让不让 B 接手 A 留下来的数据。

接着刚才的 `2-a.apk` 往下装。下面每一行都接着上一行的结果，中途没清数据。

| 这次装哪个包 | 包里带了什么 | 结果 | 装完系统认谁 |
| --- | --- | --- | --- |
| `3-b.apk` | 只有 B | 签名冲突 | A |
| `3-ab-no-data.apk` | A → B，关闭数据继承 | 签名冲突 | A |
| `3-ab.apk` | A → B，允许数据继承 | 成功 | B |
| `3-b.apk` | 第一行那份原封不动的 APK | 成功 | B |
| `4-b.apk` | 只有 B | 成功 | B |

最有意思的其实是第二行。**明明有轮换证明，系统还是拒绝了整次更新。** 它也没自作主张帮我把数据清了再装。

把这两份包里的签名历史打印出来就能看到区别。

```powershell
apksigner lineage --in 3-ab-no-data.apk --print-certs
apksigner lineage --in 3-ab.apk --print-certs
```

旧证书 A 下面的 `Has installed data capability` 一份是 `false`，另一份是 `true`。两份的 `Has permission capability` 都是 `true`。翻到 [Android 14 包管理器检查更新签名的代码](https://github.com/aosp-mirror/platform_frameworks_base/blob/android-14.0.0_r1/services/core/java/com/android/server/pm/PackageManagerServiceUtils.java#L530-L569)，正好能看到它检查了 `INSTALLED_DATA`。

等第三行更新成功，模拟器上这个包的当前签名已经是 B 了。再装 `3-b.apk`，就是 B 覆盖 B，连 `versionCode` 都一样。最后升到第四版，再看一眼我的奶茶。

```text
> adb shell run-as com.example.teahouse cat order.txt
三分糖去冰
```

那以后发版就可以把轮换证明扔了？

等等，万一有人还停在第一版呢……我又在模拟器上从 `1-a.apk` 开始试了一遍，直接装 `4-b.apk` 果然报签名冲突，换成带轮换证明的 `3-ab.apk`，跳过第二版照样更新成功。正式发布得照顾跳版本更新的用户，别把这组实验的最后两步照搬过去。

至于一开始想到的“开一次核心破解，关掉之后还能不能更新”，这里也就有了判断依据。得看恢复正常校验后，系统记录的签名身份跟下一个包能不能对上。上面实测的是 Android 自带的密钥轮换，没测具体模块和厂商系统，单凭一次安装成功没法下结论。

## 0x03 解压 APK，签名藏哪去了？

之前写[抓包实战](/posts/http-packet-capture-app-login/)的时候用过 MT 管理器。拿它打开一个普通 APP 的 APK，一般能翻到图片、`classes.dex`、`AndroidManifest.xml`。签名不会把这些东西加密，私钥也不会跟着打进包里。

但你要是想找个 `META-INF/CERT.RSA`，还真不一定找得到。

| 签名方案 | 什么时候有的 | 在哪看 |
| --- | --- | --- |
| v1 | Android 早期 | 沿用 JAR 签名，`META-INF` 下常见 `.SF`、`.RSA` 等文件 |
| [v2](https://source.android.com/docs/security/features/apksigning/v2) | Android 7.0 | 在 ZIP 中央目录前插入 APK Signing Block，连 ZIP 结构也纳入保护 |
| [v3](https://source.android.com/docs/security/features/apksigning/v3) | Android 9 | 签名块里可以带上密钥轮换证明 |
| [v4](https://source.android.com/docs/security/features/apksigning/v4) | Android 11 | 旁边多出来的 `.apk.idsig`，配合 v2 或 v3 做增量安装 |
| [v3.1](https://source.android.com/docs/security/features/apksigning/v3-1) | Android 13 | 可以指定从哪个 Android 版本开始启用新密钥 |

没排错，v3.1 确实比 v4 晚出来。

这里还有个挺有意思的问题，假如先算整个 APK 的哈希，签完再把签名塞回 APK，文件变了，刚算的哈希不就又不对了吗？

把 v2 的 APK 摊开看就明白了。

```text
[ 文件内容等 ] [ APK Signing Block ] [ ZIP 中央目录 ] [ ZIP 结束记录 ]
```

v2 算内容摘要时，取的是第一、三、四段，结束记录里的中央目录偏移也按规范调整。签名块里另有一份受签名保护的数据，里面放着刚算好的摘要和证书等信息。这样就不用把刚写进去的签名再算一遍了。

这也解释了为什么你在压缩软件的文件列表里找不到 v2、v3 的签名。它俩压根就没作为普通文件放进去。

再看前面那个 `3-ab.apk`，用 `apksigner verify --verbose --print-certs` 查它，会看到**同一个 APK 列了两张证书**。这次打包时给 `--rotation-min-sdk-version` 填了 `33`，所以 API 24～32 对应 A，API 33 及以上对应 B。模拟器跑的是 Android 14，自然选了 B。碰到这种输出，记得连同前面的 SDK 范围一起看。

## 0x04 我朋友写了个插件，难道还得把私钥给他？

聊着聊着又扯到了权限。假如茶馆现在有菜单和账本，自己写的小组件两个都能看，朋友写的小组件只让它看菜单，怎么搞？

Android 允许 APP 在 `AndroidManifest.xml` 里自己定义权限。这次另外打了个主程序 `com.example.tea`，在 `<manifest>` 下面加了这两项。

```xml
<permission
    android:name="com.example.tea.permission.READ_BOOK"
    android:protectionLevel="signature" />

<permission
    android:name="com.example.tea.permission.READ_MENU"
    android:protectionLevel="signature|knownSigner"
    android:knownCerts="2E67BA8867D48BEDCC37447EBCEB5BF9461530F4ADA2D9E1B8F9238D9C8D0F88" />
```

`READ_BOOK` 看签名关系。比如主程序已经从 A 换到了 B，小组件还是 A 签的，只要主程序在轮换时保留了对 A 的权限信任，小组件就还有机会拿到这个权限。这里看的就是前面那个 [`permission` 开关](https://github.com/aosp-mirror/platform_frameworks_base/blob/android-14.0.0_r1/services/core/java/com/android/server/pm/permission/PermissionManagerServiceImpl.java#L3146-L3163)。

`READ_MENU` 多了 Android 12 引入的 [`knownSigner`](https://developer.android.com/guide/topics/permissions/defining)。那一长串填的是朋友的**签名证书 SHA-256 指纹**，去掉冒号。示例里这串是临时测试证书的，用你自己的时候记得换掉。系统会检查申请方当前和签名历史里的证书。

然后打了四个不同包名的空壳 APP，都用 `<uses-permission>` 申请这两项权限。装好后用 `adb shell dumpsys package 包名` 看 `granted`，结果如下。

| 谁来申请 | 读账本 | 读菜单 |
| --- | --- | --- |
| 自己签的小组件 | ✅ | ✅ |
| 朋友签的小组件 | ❌ | ✅ |
| 朋友用同一张证书签的另一个 APP | ❌ | ✅ |
| 随手生成另一套密钥签的 APP | ❌ | ❌ |

注意第三行，我只想让朋友的一个小组件看菜单，结果他另一个 APP 也拿到了权限。**我填进去的是证书指纹，压根没填他小组件的包名啊（**

这里实测到权限授予为止。真要提供菜单，还得由主程序写好接口。比如给导出的 [Service](https://developer.android.com/guide/topics/manifest/service-element) 配上 `android:permission="com.example.tea.permission.READ_MENU"`，让系统在其他 APP 绑定时检查。账本得另做保护，别顺手也从这个接口返回了。拿到读菜单的权限，既不能直接翻主程序的私有目录，也不能拿朋友的签名覆盖主程序。

### 那为什么 Shizuku 的权限能手动给？

翻了下 [Shizuku 管理器的 AndroidManifest.xml](https://github.com/RikkaApps/Shizuku/blob/master/manager/src/main/AndroidManifest.xml)，它还真就自己定义了个权限组。内部用的 `MANAGER` 是 `signature`，给第三方 APP 申请的 `API_V23` 则是 `dangerous`，属于运行时权限，所以有些系统的权限管理里可以单独看到它。

至于授权后为什么能干平时干不了的事，可以看看 [Shizuku 的工作原理](https://shizuku.rikka.app/introduction/)。APP 通过 Binder 把请求交给已经启动的 Shizuku 服务处理。服务一停，哪怕权限开关还亮着，活也没人干了。让 Shizuku 帮忙发起普通安装请求，最终也要过包管理器那关，它手里可没有 A 的私钥。

## 0x05 真碰到签名冲突怎么查？

先别急着卸载。正常卸载会[删除应用专属存储里的文件](https://developer.android.com/training/data-storage/app-specific)，能导出的数据先导出来。

如果旧 APK 早就删了，只剩手机里装着的那份，连上 ADB，下面这几行就能把它取出来跟新版比。把包名和新版文件名换成你自己的，目录里别放同名的 `installed.apk`。这里假设只连了一台已授权设备。

```powershell
$pkg = 'com.example.teahouse'
$base = adb shell pm path $pkg |
    Where-Object { $_ -match '/base\.apk$' } |
    Select-Object -First 1
if (!$base) { throw '没找到 base.apk，先检查包名和设备' }

adb pull ($base -replace '^package:', '') .\installed.apk
if ($LASTEXITCODE) { throw '读取安装包失败' }

apksigner verify --verbose --print-certs .\installed.apk
apksigner verify --verbose --print-certs .\new.apk
```

分包应用可能列出来一堆 `split_*.apk`。这里只拿 `base.apk` 对证书，拿它当完整安装包备份可能会缺东西。

- **自己编译的 APK 装不上**，先在 Android 项目里跑 `.\gradlew.bat signingReport`。Debug 默认有自己的调试密钥，换台电脑重新生成一套，哪怕拉的同一个 Git 提交也可能装不上。一个 `.jks` 密钥库里可以存好几套私钥和证书，正式包还得核对选了哪个 `alias`。
- **GitHub 版跟 Google Play 版装不到一块**，先对比实际下发的 APK。用了 [Play 应用签名](https://developer.android.com/studio/publish/app-signing) 后，开发者上传 AAB 用的上传密钥，和 Play 给用户的 APK 签名用的密钥可以不同。丢了上传密钥可以申请重置，用户手机上的签名不受影响。
- **两边验签都过，证书却对不上**，看看有没有前面说的轮换记录。毫无关系的两套签名，优先找原渠道的更新包。我还试了 `adb install -r -d 2-b.apk`，照样报签名冲突。[`-r` 管覆盖安装，`-d` 管允许降级](https://developer.android.com/tools/adb)，都没法替 A 签字。

如果是自己保管的发布私钥弄丢了，之前也没做好轮换证明，光有源码、旧 APK 和导出来的证书，没法补签那份 `A → B`。所以备份项目的时候记得把密钥库也单独加密备份好，别往公开仓库里一扔就完事了……

## 0x06 自己点杯奶茶试试

最后把生成前面那几份测试包的代码也丢这儿。Windows 下用 PowerShell 7.3 或以上，装好 JDK、Android SDK Platform 34 和 Build Tools 36.0.0。`ANDROID_HOME` 指向 SDK 目录，`keytool`、`aapt2`、`apksigner` 和 `adb` 都加进 `PATH`。

这段只在当前目录新建一个以 `tea-` 开头的文件夹，生成测试密钥和 APK，不会往手机上装东西。**示例密码是公开的，生成的密钥只用来做实验。**

```powershell
& {
    $ErrorActionPreference = 'Stop'
    $PSNativeCommandUseErrorActionPreference = $true
    $work = New-Item -ItemType Directory -Path ("tea-" + [guid]::NewGuid().ToString('N'))
    Push-Location -LiteralPath $work.FullName
    try {
        # 仅供本次实验的两套密钥，证书名字故意填成一样
        foreach ($k in 'a', 'b') {
            keytool -genkeypair -keystore "$k.p12" -storetype PKCS12 -alias tea -keyalg RSA -keysize 2048 -validity 3650 -dname "CN=TeaHouse" -storepass tea-demo
        }

        foreach ($v in 1, 2, 3, 4) {
@"
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    package="com.example.teahouse" android:versionCode="$v">
    <uses-sdk android:minSdkVersion="24" android:targetSdkVersion="34" />
    <application android:label="TeaHouse" android:hasCode="false"
        android:debuggable="true" android:allowBackup="false" />
</manifest>
"@ | Set-Content AndroidManifest.xml -Encoding utf8NoBOM
            aapt2 link --manifest AndroidManifest.xml -I "$env:ANDROID_HOME\platforms\android-34\android.jar" -o "unsigned-$v.apk"
        }

        $a = '--ks', 'a.p12', '--ks-pass', 'pass:tea-demo'
        $b = '--ks', 'b.p12', '--ks-pass', 'pass:tea-demo'
        foreach ($v in 1, 2) {
            apksigner sign @a --out "$v-a.apk" "unsigned-$v.apk"
        }
        foreach ($v in 2, 3, 4) {
            apksigner sign @b --out "$v-b.apk" "unsigned-$v.apk"
        }

        # 两份轮换证明只改 installed-data，权限信任都保留
        foreach ($flag in 'true', 'false') {
            $name = if ($flag -eq 'true') { '3-ab' } else { '3-ab-no-data' }
            apksigner rotate --out "$name.bin" --old-signer @a --set-installed-data $flag --set-permission true --new-signer @b
            apksigner sign @a --next-signer @b --lineage "$name.bin" --rotation-min-sdk-version 33 --out "$name.apk" unsigned-3.apk
        }
        Write-Host "测试包已生成在 $($work.FullName)"
    } finally {
        Pop-Location
    }
}
```

进入它最后输出的目录。只连一台全新的 Android 14 模拟器，按顺序一行行跑。空壳 APP 没有桌面图标，不用找了。

```powershell
adb install 1-a.apk
adb shell "run-as com.example.teahouse sh -c 'echo 三分糖去冰 > order.txt'"

adb install -r 2-b.apk           # 签名冲突
adb install -r 2-a.apk           # 成功
adb install -r 3-b.apk           # 签名冲突
adb install -r 3-ab-no-data.apk  # 签名冲突
adb install -r 3-ab.apk          # 成功，当前签名变成 B
adb install -r 3-b.apk           # 同一份包，这回能装了
adb install -r 4-b.apk           # 成功

adb shell run-as com.example.teahouse cat order.txt
```

折腾了四个版本，奶茶还是三分糖去冰。

至于一开始为什么不直接卸载重装……我奶茶还没拿呢（
