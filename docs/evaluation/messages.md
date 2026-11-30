# Message checks on the UCI SMS Spam Collection

747 spam and 4827 legitimate texts (2012, UK; many spam texts are prize, premium-rate and "claim now" scams). On the device only.

| Sign | On spam | On legitimate | Measured likelihood ratio |
|---|---|---|---|
| asks_code | 0.0% (0/747) | 0.1% (3/4827) | 0.9 |
| odd_payment | 4.8% (36/747) | 0.0% (1/4827) | 157.1 |
| premium_reply | 28.2% (211/747) | 0.0% (0/4827) | 2730.3 |
| prize | 18.1% (135/747) | 0.0% (1/4827) | 583.1 |
| risky_link | 0.1% (1/747) | 0.0% (0/4827) | 19.4 |
| tactic:secrecy | 0.0% (0/747) | 0.1% (4/4827) | 0.7 |
| tactic:urgency | 11.5% (86/747) | 4.0% (194/4827) | 2.9 |

At least one lure sign: 40.7% (304/747) of spam, 0.1% (5/4827) of legitimate texts.

Legitimate texts with a lure sign, for inspection: "Congratulations ore mo owo re wa. Enjoy it and i wish you many happy m"; "Send me your id and password
"; "Please protect yourself from e-threats. SIB never asks for sensitive i"; "Hi did u decide wot 2 get 4 his bday if not ill prob jus get him a vou"; "Please protect yourself from e-threats. SIB never asks for sensitive i"
