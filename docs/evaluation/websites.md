# Website address checks: phishing vs legitimate

2300 phishing sites (OpenPhish community feed + Phishing.Database active links, one URL per site) and 1993 legitimate sites (Tranco top 1,000 + 1,000 from ranks 1,000–200,000). Address only: no page was opened, so the page checks (forms, scripts, title) and the cloud lookups (Web Risk, domain age) are not part of this.

| Sign | On phishing | On legitimate | Measured likelihood ratio |
|---|---|---|---|
| brand_in_host | 3.7% (85/2300) | 0.3% (5/1993) | 13.5 |
| brand_lookalike | 0.3% (7/2300) | 0.1% (2/1993) | 2.6 |
| ip_host | 1.5% (35/2300) | 0.0% (0/1993) | 61.5 |
| long_host | 5.8% (133/2300) | 0.2% (3/1993) | 33.1 |
| punycode | 0.1% (2/2300) | 0.1% (1/1993) | 1.4 |
| risky_tld | 5.0% (114/2300) | 0.6% (12/1993) | 7.9 |
| risky_tld_high | 4.2% (97/2300) | 0.3% (5/1993) | 15.4 |

Address checks alone: **19.0% (436/2300) of phishing flagged** ("Suspect" or "Fishy"), **1.4% (27/1993) of legitimate flagged**, AUC 0.59.

Legitimate sites wrongly flagged, for inspection: googletagservices.com (brand_in_host); chatgpt.site (risky_tld); adobedc.net (brand_lookalike); myhuaweicloud.com (brand_in_host); hicloud.com (brand_lookalike); shopeemobile.com (brand_in_host); eu-1-id5-sync.com (long_host); soksibuk.xyz (risky_tld); yaysecurityapp.xyz (risky_tld); sharepoint-mil.us (brand_in_host); xtremestream.xyz (risky_tld); pdfbookeditor.live (risky_tld); w-r-3-t.com (long_host); clothoffalternative.xyz (risky_tld); shayu260522.top (risky_tld_high)
