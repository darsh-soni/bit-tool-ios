/** Synthetic headers (example.* domains, RFC 5737 / RFC 3849 addresses only). */
export const SAMPLE_HEADERS = `Received: from filter.example.net (2001:db8:10::25) by mbx.example.net
\t(2001:db8:20::30) with Microsoft SMTP Server (version=TLS1_2,
\tcipher=TLS_ECDHE_RSA_WITH_AES_256_GCM_SHA384) id 15.20.8158.17; Wed, 25 Nov
\t2026 14:01:47 +0000
Authentication-Results: mx.example.net; spf=pass (sender IP is 192.0.2.25)
 smtp.mailfrom=bounce.example.com; dkim=pass (signature was verified)
 header.d=example.com; dmarc=pass action=none header.from=example.com;
 compauth=pass reason=100
X-MS-Exchange-Organization-SCL: 1
X-Forefront-Antispam-Report: CIP:192.0.2.25;CTRY:CA;LANG:en;SCL:1;SRV:;IPV:NLI;SFV:NSPM;
 H:smtp.example.com;PTR:smtp.example.com;CAT:NONE;SFS:(13230040);DIR:INB;
X-Microsoft-Antispam: BCL:0;ARA:13230040;
Received: from mx1.example.net (mx1.example.net [198.51.100.7]) by
 filter.example.net with SMTP; Wed, 25 Nov 2026 14:01:45 +0000
ARC-Authentication-Results: i=1; mx1.example.net; spf=pass
 smtp.mailfrom=bounce.example.com; dkim=pass header.d=example.com; dmarc=pass
 header.from=example.com
Received: from smtp.example.com (smtp.example.com [192.0.2.25])
\tby mx1.example.net (Postfix) with ESMTPS id 4AbCdE
\tfor <sam@example.net>; Wed, 25 Nov 2026 14:00:02 +0000 (UTC)
Received: from [192.0.2.10] (helo=laptop.example.com) by smtp.example.com
 with ESMTPSA; Wed, 25 Nov 2026 09:00:00 -0500
Return-Path: <bounce+123@bounce.example.com>
From: "Alex Example" <alex@example.com>
Reply-To: billing@example.org
To: Sam Sample <sam@example.net>
Subject: Invoice 1234 for
 November
Date: Wed, 25 Nov 2026 09:00:00 -0500
Message-ID: <abc123@example.com>
MIME-Version: 1.0
Content-Type: text/plain; charset=utf-8

Hello: this body line must be ignored.
`;
