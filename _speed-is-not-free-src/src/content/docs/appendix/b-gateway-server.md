---
title: "附录B 什么是网关服务器"
description: "从 apache httpd 到 nginx/openresty/envoy：网关服务器的生态位与现代用法。"
legacySlug: "appendix/gateway-server"
---

前面提到，我们在应用服务器前面会有一个被称为 http server 或者网关服务器的服务。在二十年前主流的是被称作 httpd 的 apache server，这个组件和MySQL、Linux、PHP共同构成了二十世纪初互联网的基石，LAMP生态；在更早的 .com 热潮中，还流行过windows平台的 IIS，在所谓的 web 2.0时代，主流是被称作网关服务器或者反向代理服务器的 nginx，我经常会使用 nginx 的一个变种，openresty；它在 nginx 中集成了 lua 脚本，使我们可以用 c 级别的性能实现动态的程序逻辑。现代这个生态位也出现了面向更复杂业务的 envoy 和 kong 等新产品，它们总的思路是将不同的网络请求路由到不同的后端组件。而它们本身通常是 c/c++ 或者 rust 这样的高性能开发语言实现的，其性能比应用服务器快几个数量级，功能相对简单。

在本书的实践里，openresty 不只是路由和静态资源的分发者：从 bitmap 方案开始，整个抢座业务逻辑（仲裁、位图、落盘队列、甚至 LCG 数列生成）都被搬进了 openresty 内部，用 lua 实现。这正是网关服务器的现代用法——它既是流量入口，也可以是离请求最近的计算层。
