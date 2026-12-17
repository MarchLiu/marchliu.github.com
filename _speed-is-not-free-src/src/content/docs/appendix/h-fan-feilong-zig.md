---
title: "附录H 飞龙的返场时间"
description: "范飞龙博士的 go 基准与 zig 返场作品：新兴系统编程语言的性能极限观察。"
legacySlug: "appendix/fan-feilong-zig"
---

第 4 章提到的范飞龙博士的 go 版本（QPS 5.23 万，五分钟内支持一千五百多万用户，https://github.com/zigslice/seat-reservation-go-wal ）是本书所有方案的重要基准。

范博士还有另一个高性能计算的版本 https://github.com/zigslice/seat-reservation-zig-wal ，同样通过控制 wal 实现更好的io性能。只不过使用 zig语言开发，zig 被视作是 c 的现代竞争者，它的性能极限是一个非常值得研究的事情。

zig 是一门新兴的系统编程语言：它保留了 c 级别的内存控制与零开销抽象，同时在编译期计算（comptime）、交叉编译工具链、内存安全检测等方面做了现代化设计，没有隐藏的控制流和隐藏的内存分配。用 zig 实现同一个抢座服务，如果 c/lua 技术栈的 openresty 能摸到八万到十二万 qps 的区间，zig 理论上应当处于同一数量级甚至更高，而开发体验和安全保障则比手写 c 好得多。对性能工程感兴趣的读者，可以关注 zig 生态在这类极限场景下的表现。
