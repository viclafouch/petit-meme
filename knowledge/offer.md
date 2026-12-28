# The offer

Petit Meme has two plans: Free and Premium. Premium lifts the caps and adds comfort.

## What Free keeps

Every Meme, to watch, for every [audience](audiences.md). Each day, a free person takes a set number of Memes away, downloads and shares together: enough to send a few to friends, not to build a collection. The count follows the Memes, not the clicks: a Meme taken again the same day costs nothing more, and copying a link takes no file, so it never counts. The day ends at midnight where the person is, and the next day starts a fresh count. A Visitor counts by connection, a User by account, and the Studio keeps its own cap. The downloaded video carries a watermark. With an account, bookmarks, Studio captions and AI searches come with a cap. A cap only stops the next one: a free User keeps every bookmark already saved, even past the cap after Premium ends, and the bookmarks page says when the cap is reached.

## What Premium adds

- **The video without the watermark**, straight from the original file.
- **The sound of every Meme.** Some Memes work as sound alone, like a voice message: the person who receives it hears the joke with no picture to give it away. Others need the picture. Sending the sound is a fun surprise, and that is why it is Premium only.
- **No daily limit** on downloads and shares.
- **No personal caps** on bookmarks, the Studio and the AI search.
- **No invitations to subscribe.**

## How Premium is sold

Premium is pushed in the right place and at the right moment. A free person keeps one quiet way in on every page, a link that waits to be chosen and never interrupts. Everything else waits for a reason. When a free person takes a Meme away, the panel shows the three forms it can take: the video with the logo, the video without it, and the sound. The free one is chosen first, so taking it costs nothing more. The two others are marked Premium, show what they give on the Meme itself, and only then their price. Where there is no room for the panel, reaching for a Premium form opens an invitation, and its secondary choice still gives the free video. The daily limit is the one place Premium stands in the way: past it, the next Meme waits for the next day, or for Premium. The panel says the limit in one quiet line, never how many are left. Premium never interrupts on its own: a free person who takes the free video gets it straight away, and hears nothing about Premium afterwards. On a phone, the app is offered after an export, once. A computer never gets the app offer after an export.

The welcome offer has its own banner at the top of the site, for the people who can take it. Closed, it stays closed, and comes back only with a new offer.

Every screenshot and video that shows Petit Meme, on the site, in the browser's install dialog or in a pull request, is taken as a Premium persona: no watermark, no Premium badge, the whole product at its best.

## The welcome offer

A person who never paid for Premium gets the first month of the monthly plan at a reduced price, then the usual price. The server decides who can take it, so a former subscriber never reads a price they would not pay. The offer runs with no end date: no screen invents an urgency, a countdown or a sale. The discount is always measured against the price people really pay from the second month, and that price is written next to the reduced one, because a discount on a price never charged would mislead, and the law forbids it.

## The subscription

- **Plans.** Monthly or yearly. The yearly plan costs less per month.
- **Start.** Payment through Stripe. Premium opens as soon as the payment goes through.
- **Cancellation.** One click, through the Stripe customer portal. Premium stays until the end of the period already paid, and the screens say "ends on" instead of "renews on". A cancelled subscription can be restored before that date.
- **Failed payment.** Premium holds while Stripe retries the payment, and closes when Stripe gives up and cancels the subscription. A failed renewal is almost always involuntary, like an expired card, so the person keeps what they meant to pay for. The screens say the payment fails and lead to the Stripe customer portal to fix it.
- **Invoices.** Stripe sends and keeps them.
- **Account deletion.** A User who pays cancels first. Deleting the account also deletes the Stripe customer.

## Premium offered

The Creator gives lifetime Premium to friends and family, with no payment. A gift never touches someone who pays. The person gets a gift email in their language, and their screens say "offered for life" with no invitation to pay. Paying Premium and offered Premium stay separate everywhere: a figure about paying subscribers never counts a gift.

## One way to count

Every screen that shows a subscription uses the same states and the same figures: the administration, the User's profile, the emails and the weekly recap. The states are:

- **Active**: Premium, renews on a date
- **Ending**: cancelled, still Premium until a date
- **Payment failing**: still Premium while Stripe retries
- **Ended**: the subscription is over
- **Offered**: lifetime Premium from the Creator
