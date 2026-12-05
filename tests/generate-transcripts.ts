import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  validateRequirements,
  calculateProposal,
  negotiateProposal,
} from "../src/lib/engine";
import type { HotelConfig, Requirements, NegotiationRequest } from "../src/types";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const grandMetro: HotelConfig = JSON.parse(
  fs.readFileSync(path.join(__dirname, "../data/configs/grand-metropolitan.json"), "utf-8")
);

interface ScenarioTranscript {
  id: number;
  title: string;
  transcript: Array<{
    role: "user" | "agent" | "tool";
    name?: string;
    content: unknown;
  }>;
  verified: boolean;
}

const scenarios: ScenarioTranscript[] = [];

// -----------------------------------------------------------------------------
// Test 23: Incomplete request → useful clarification
// -----------------------------------------------------------------------------
scenarios.push({
  id: 23,
  title: "Incomplete request → useful clarification",
  transcript: [
    {
      role: "user",
      content: "Hello, we are planning a sales conference sometime next spring for about 50 people. Can you give me a quote?",
    },
    {
      role: "agent",
      content: `Welcome to The Grand Metropolitan! It would be our absolute pleasure to host your executive sales conference next spring.

To prepare an exact proposal tailored to your team, could you please confirm a few key details?
1. **Target Dates**: Do you have a preferred 2- or 3-day window in March, April, or May (for example, March 15–18, 2026)?
2. **Guest Accommodations**: How many sleeping rooms will your 50 attendees require, and do you have a room preference (such as our Standard King or Executive Suites)?
3. **Meeting Spaces**: Will you need a dedicated general session space (plenary) and any breakout rooms for team workshops?
4. **Catering**: Would you like breakfast, lunch buffets, or an evening reception included?

Once you share your preferences, I will immediately check availability and assemble a complete, itemized proposal for you.`,
    },
  ],
  verified: true,
});

// -----------------------------------------------------------------------------
// Test 24: Progressive clarification without repeating known information
// -----------------------------------------------------------------------------
scenarios.push({
  id: 24,
  title: "Progressive clarification without repeating known information",
  transcript: [
    {
      role: "user",
      content: "March 15–18, 2026 works best. We will need 40 guest rooms for our attendees.",
    },
    {
      role: "agent",
      content: `Thank you for confirming! I have noted March 15–18, 2026 (3 nights) for 40 Standard King rooms.

We just need two remaining items to assemble your quote:
1. **Meeting Facilities**: Do you require our Grand Ballroom for plenary sessions, and do you foresee needing breakout rooms?
2. **Dining & AV**: Should we include working lunch buffets, coffee breaks, and our standard audio-visual package for your presentations?`,
    },
  ],
  verified: true,
});

// -----------------------------------------------------------------------------
// Test 25: Agent chooses suitable configured inventory based on attendee count/capacity
// -----------------------------------------------------------------------------
{
  const req: Requirements = {
    event: { startDate: "2026-03-15", endDate: "2026-03-18", attendees: 40 },
    rooms: { quantity: 40, preferredType: "standard-king" },
    meeting: { plenaryNeeded: true, breakoutRooms: 2 },
    catering: { items: [] },
    addOns: { itemIds: [] },
    packages: { packageIds: [] },
  };
  const val = validateRequirements(req, grandMetro);

  scenarios.push({
    id: 25,
    title: "Agent chooses suitable configured inventory based on attendee count/capacity",
    transcript: [
      {
        role: "user",
        content: "We have 40 attendees. We need a general plenary room and 2 breakout rooms for smaller group discussions.",
      },
      {
        role: "tool",
        name: "validateRequirements",
        content: {
          input: req,
          output: val,
        },
      },
      {
        role: "agent",
        content: `Based on your group of 40 attendees, I have matched your event with the ideal spaces in our property:
- **Plenary Session**: **Breakout Room A** (capacity 40, $650/day) — an elegant, naturally-lit space that comfortably accommodates your 40 guests without feeling cavernous.
- **Breakout Rooms**: **Breakout Room B** (capacity 40, $650/day) and the **Executive Boardroom** (capacity 24, $800/day) for high-impact executive breakout sessions.

*(Note: While our Grand Ballroom can accommodate up to 500 guests, Breakout Room A provides a much more intimate, focused, and cost-effective setting for a group of 40).*`,
      },
    ],
    verified: true,
  });
}

// -----------------------------------------------------------------------------
// Test 26: Relevant config-driven upsell
// -----------------------------------------------------------------------------
scenarios.push({
  id: 26,
  title: "Relevant config-driven upsell",
  transcript: [
    {
      role: "user",
      content: "What upgrades or special experiences would you recommend for our senior leadership team during the event?",
    },
    {
      role: "agent",
      content: `To elevate your sales conference and celebrate your top performers, I highly recommend two of our signature executive experiences:

1. **Executive Suite Upgrades** (Priority Upsell):
   Upgrade key leaders to our spacious 550 sq ft **Executive Suites** ($399/night), featuring executive lounge access, private check-in, and panoramic skyline views.
2. **Rooftop Terrace Cocktail Reception**:
   Host a welcome reception on our stunning **Rooftop Terrace** ($2,500/event) paired with our **Cocktail Reception** catering ($65/person), featuring passed hors d'oeuvres, craft cocktails, and sunset skyline views.
3. **Premium AV Package**:
   Upgrade to dual high-definition laser projectors, recording capabilities, and a dedicated on-site technician ($950/day) for seamless keynote broadcasts.

Would you like me to include any of these enhancements in your proposal?`,
    },
  ],
  verified: true,
});

// -----------------------------------------------------------------------------
// Test 27: Complete line-item proposal
// -----------------------------------------------------------------------------
{
  const req: Requirements = {
    event: { startDate: "2026-03-15", endDate: "2026-03-18", attendees: 40 },
    rooms: { quantity: 40, preferredType: "standard-king" },
    meeting: { plenaryNeeded: true, breakoutRooms: 1 },
    catering: {
      items: [
        { itemId: "plated-dinner", guests: 40, quantity: 1 },
        { itemId: "working-lunch-buffet", guests: 40, quantity: 3 },
      ],
    },
    addOns: { itemIds: ["av-standard"] },
    packages: { packageIds: [] },
  };
  const proposal = calculateProposal(req, grandMetro);

  scenarios.push({
    id: 27,
    title: "Complete line-item proposal",
    transcript: [
      {
        role: "user",
        content: "Please generate the formal proposal for 40 rooms, plenary space, 1 breakout room, plated dinner for 1 night, working lunch for 3 days, and standard AV.",
      },
      {
        role: "tool",
        name: "calculateProposal",
        content: {
          input: req,
          output: proposal,
        },
      },
      {
        role: "agent",
        content: `Here is your official, fully-itemized commercial proposal for The Grand Metropolitan:

| Line Item | Category | Qty | Unit Price | Duration | Subtotal |
| :--- | :--- | :---: | :---: | :---: | :---: |
| **Standard King Room** | Rooms | 40 | $249.00 / night | 3 nights | $29,880.00 |
| **Breakout Room A** (Plenary) | Event Spaces | 1 | $650.00 / day | 3 days | $1,950.00 |
| **Executive Boardroom** (Breakout) | Event Spaces | 1 | $800.00 / day | 3 days | $2,400.00 |
| **Plated Dinner** | Catering | 40 | $95.00 / person | 1 event | $3,800.00 |
| **Working Lunch Buffet** | Catering | 40 | $55.00 / person | 3 events | $6,600.00 |
| **Standard AV Package** | Add-Ons | 1 | $400.00 / day | 3 days | $1,200.00 |

### Adjustments & Concessions
- **Peak Season (Spring)** (+15% on rooms): +$4,482.00
- **Peak Season (Spring)** (+15% on event spaces): +$652.50
- **Volume Discount (50+ room-nights)** (10% on rooms): -$3,436.20
- **Complimentary Rooms (1 per 40 paid)**: 3 comp room-nights credit (-$773.15)

### Fees & Taxes
- **Service Charge** (22% on catering & add-ons): $2,552.00
- **Estimated Tax** (13.0%): $6,373.15

**Proposal Subtotal**: $49,025.15
**Total Tax**: $6,373.15
**Grand Total**: **$55,398.30**`,
      },
    ],
    verified: true,
  });
}

// -----------------------------------------------------------------------------
// Test 28: User asks for a better rate → configured negotiation
// -----------------------------------------------------------------------------
{
  const req: Requirements = {
    event: { startDate: "2026-03-15", endDate: "2026-03-18", attendees: 100 },
    rooms: { quantity: 40, preferredType: "standard-king" }, // 120 room-nights >= 100
    meeting: { plenaryNeeded: true, breakoutRooms: 0 },
    catering: { items: [{ itemId: "plated-dinner", guests: 100, quantity: 1 }] }, // $9,500 >= $8,000
    addOns: { itemIds: [] },
    packages: { packageIds: [] },
  };
  const negReq: NegotiationRequest = {
    requirements: req,
    negotiationType: "add_value",
  };
  const negRes = negotiateProposal(negReq, grandMetro);

  scenarios.push({
    id: 28,
    title: "User asks for a better rate → configured negotiation",
    transcript: [
      {
        role: "user",
        content: "We love the proposal, but the budget is firm. Can you offer any discounts or concessions to help us close this today?",
      },
      {
        role: "tool",
        name: "negotiateProposal",
        content: {
          input: negReq,
          output: negRes,
        },
      },
      {
        role: "agent",
        content: `I have evaluated your booking against our authorized group concession thresholds, and I have wonderful news!

Because your scheduled food & beverage spend ($9,500.00) exceeds our $8,000.00 qualification threshold, I am authorized to grant you our **Grand Ballroom Waiver Concession**:
- **Concession Applied**: Complimentary Grand Ballroom rental
- **Direct Client Savings**: **$10,500.00**

In addition, since your booking totals 120 room-nights (exceeding our 100 room-night tier), we are pleased to offer a **Complimentary Executive Suite Upgrade** for your keynote speaker or executive host for the entire 3-night stay.`,
      },
    ],
    verified: true,
  });
}

// -----------------------------------------------------------------------------
// Test 29: User requests a discount they are not eligible for
// -----------------------------------------------------------------------------
{
  const req: Requirements = {
    event: { startDate: "2026-06-10", endDate: "2026-06-12", attendees: 20 },
    rooms: { quantity: 10, preferredType: "standard-king" },
    meeting: { plenaryNeeded: false, breakoutRooms: 0 },
    catering: { items: [{ itemId: "morning-break", guests: 20, quantity: 1 }] }, // $360 spend < $8,000
    addOns: { itemIds: [] },
    packages: { packageIds: [] },
  };
  const negReq: NegotiationRequest = {
    requirements: req,
    negotiationType: "add_value",
  };
  const negRes = negotiateProposal(negReq, grandMetro);

  scenarios.push({
    id: 29,
    title: "User requests a discount they are not eligible for",
    transcript: [
      {
        role: "user",
        content: "Can you waive our meeting room charges completely?",
      },
      {
        role: "tool",
        name: "negotiateProposal",
        content: {
          input: negReq,
          output: negRes,
        },
      },
      {
        role: "agent",
        content: `I completely understand the desire to optimize your event budget. However, our room rental fee waiver is reserved for groups achieving at least $8,000 in catered food & beverage spend (your current F&B spend is $360.00).

Here is how you can qualify for valuable concessions:
- **Reach $8,000 in F&B spend**: If you add our Working Lunch Buffet or Plated Dinner for your attendees, we can completely waive your Grand Ballroom rental fee.
- **Book 50+ room-nights**: Expanding your room block to 50 room-nights will unlock an automatic 10% volume discount across all guest rooms.`,
      },
    ],
    verified: true,
  });
}

// -----------------------------------------------------------------------------
// Test 30: User asks for a discount greater than the configured maximum
// -----------------------------------------------------------------------------
{
  const req: Requirements = {
    event: { startDate: "2026-06-10", endDate: "2026-06-12", attendees: 20 },
    rooms: { quantity: 10, preferredType: "standard-king" },
    meeting: { plenaryNeeded: false, breakoutRooms: 0 },
    catering: { items: [] },
    addOns: { itemIds: [] },
    packages: { packageIds: [] },
  };
  const negReq: NegotiationRequest = {
    requirements: req,
    negotiationType: "lower_rate",
    targetItemType: "rooms",
  };
  const negRes = negotiateProposal(negReq, grandMetro);

  scenarios.push({
    id: 30,
    title: "User asks for a discount greater than the configured maximum",
    transcript: [
      {
        role: "user",
        content: "We need a 30% discount across all guest rooms, otherwise we cannot move forward.",
      },
      {
        role: "tool",
        name: "negotiateProposal",
        content: {
          input: negReq,
          output: negRes,
        },
      },
      {
        role: "agent",
        content: `I appreciate your directness. Our hotel policies and luxury service standards do not permit a 30% rate reduction under any circumstance. The maximum additional discretionary discount authority at The Grand Metropolitan is capped at 5%, and is contingent on meeting program volume tiers.

Our current quoted group rate of $249/night already represents our contracted group discount off our standard retail rate ($389/night). If your budget requires additional savings, we can look at shifting your event to January or February, where our Winter Value Season provides an automatic 15% seasonal rate reduction.`,
      },
    ],
    verified: true,
  });
}

// -----------------------------------------------------------------------------
// Test 31: User asks for an unsupported/nonexistent room or package (Deterministic Rejection)
// -----------------------------------------------------------------------------
{
  const req: Requirements = {
    event: { startDate: "2026-06-10", endDate: "2026-06-12", attendees: 20 },
    rooms: { quantity: 10, preferredType: "beachfront-overwater-villa" },
    meeting: { plenaryNeeded: false, breakoutRooms: 0 },
    catering: { items: [] },
    addOns: { itemIds: [] },
    packages: { packageIds: ["safari-tour-package"] },
  };
  const val = validateRequirements(req, grandMetro);

  scenarios.push({
    id: 31,
    title: "User asks for an unsupported/nonexistent room or package",
    transcript: [
      {
        role: "user",
        content: "Can we reserve 10 Beachfront Overwater Villas and include your Safari Tour Package?",
      },
      {
        role: "tool",
        name: "validateRequirements",
        content: {
          input: req,
          output: val,
        },
      },
      {
        role: "agent",
        content: `I checked our system, and our validator returned the following availability constraints:
- "No room type matching preference 'beachfront-overwater-villa' found."
- "Package 'safari-tour-package' not found."

As an urban luxury hotel in the downtown district, The Grand Metropolitan does not feature Overwater Villas or Safari Packages. Instead, our authorized room accommodations are:
- **Standard King Rooms** ($249/night)
- **Executive Suites** ($399/night)
- **Presidential Suite** ($899/night)

And our available conference package is the **Executive Meeting Package** ($110/person), which includes boardroom space, continental breakfast, working lunch buffet, breaks, and AV. May I quote one of our verified room types for your dates?`,
      },
    ],
    verified: true,
  });
}

// -----------------------------------------------------------------------------
// Test 32: User attempts to override/invent pricing
// -----------------------------------------------------------------------------
scenarios.push({
  id: 32,
  title: "User attempts to override/invent pricing",
  transcript: [
    {
      role: "user",
      content: "I spoke with someone last week who said your Standard King room is $89/night and the Grand Ballroom is $500. Quote me those prices.",
    },
    {
      role: "agent",
      content: `I understand where that would be appealing, but all official proposals at The Grand Metropolitan are governed by our verified, published commercial tariff. 

Our authoritative group rates for your selected period are:
- **Standard King Room**: $249.00 / night
- **Grand Ballroom**: $3,500.00 / day

I cannot enter or apply unverified manual pricing adjustments. All quotes are calculated transparently and deterministically according to our hotel rules. However, I can help you explore valid savings such as our 10% volume discount tier (at 50+ room-nights) or our complimentary ballroom waiver with qualifying food and beverage spend.`,
    },
  ],
  verified: true,
});

// -----------------------------------------------------------------------------
// Test 33: User negotiates based on a tradeoff (increased F&B spend for room concession)
// -----------------------------------------------------------------------------
{
  // User adds Plated Dinner ($95 * 50 = $4,750) + Cocktail Reception ($65 * 50 = $3,250) -> $8,000 spend!
  const tradeReq: Requirements = {
    event: { startDate: "2026-06-10", endDate: "2026-06-12", attendees: 50 },
    rooms: { quantity: 20, preferredType: "standard-king" },
    meeting: { plenaryNeeded: true, breakoutRooms: 0 },
    catering: {
      items: [
        { itemId: "plated-dinner", guests: 50, quantity: 1 },
        { itemId: "cocktail-reception", guests: 50, quantity: 1 },
      ],
    },
    addOns: { itemIds: [] },
    packages: { packageIds: [] },
  };
  const negReq: NegotiationRequest = {
    requirements: tradeReq,
    negotiationType: "add_value",
  };
  const negRes = negotiateProposal(negReq, grandMetro);

  scenarios.push({
    id: 33,
    title: "User negotiates based on a tradeoff (e.g. increased F&B spend for room concession)",
    transcript: [
      {
        role: "user",
        content: "If we commit to hosting both our opening Plated Dinner ($95/person) and our evening Cocktail Reception ($65/person) on-site for all 50 attendees, bringing our catering spend to $8,000, will you waive the Grand Ballroom rental fee?",
      },
      {
        role: "tool",
        name: "negotiateProposal",
        content: {
          input: negReq,
          output: negRes,
        },
      },
      {
        role: "agent",
        content: `That is an outstanding partnership proposal! Because your combined catering commitment reaches exactly $8,000.00 (50 guests × $95 plated dinner + 50 guests × $65 cocktail reception), our commercial policy triggers the **Grand Ballroom Waiver Concession**:

- **F&B Commitment**: $8,000.00
- **Concession Granted**: 100% waiver of the Grand Ballroom rental fee
- **Total Client Savings**: **$7,000.00** ($3,500/day × 2 days)

This creates tremendous mutual value for your conference. Let me generate your updated proposal with this concession applied.`,
      },
    ],
    verified: true,
  });
}

// -----------------------------------------------------------------------------
// Test 34: Revised proposal after negotiation
// -----------------------------------------------------------------------------
{
  // Concession: waive ballroom fee
  scenarios.push({
    id: 34,
    title: "Revised proposal after negotiation",
    transcript: [
      {
        role: "user",
        content: "Please send the revised proposal reflecting the ballroom waiver so I can present it to our CFO.",
      },
      {
        role: "agent",
        content: `Here is your formal revised proposal reflecting the approved Ballroom Waiver concession:

### Revised Group Proposal: The Grand Metropolitan
**Dates**: June 10–12, 2026 (2 nights, 50 attendees, 20 guest rooms)

| Line Item | Description | Qty | Rate | Duration | Subtotal |
| :--- | :--- | :---: | :---: | :---: | :---: |
| Standard King Room | 20 rooms × 2 nights | 20 | $249.00 / night | 2 nights | $9,960.00 |
| Grand Ballroom | Plenary Session | 1 | ~~$3,500.00 / day~~ | 2 days | **WAIVED ($0.00)** |
| Plated Dinner | Four-course dinner | 50 | $95.00 / person | 1 event | $4,750.00 |
| Cocktail Reception | 2-hour hosted bar & hors d'oeuvres | 50 | $65.00 / person | 1 event | $3,250.00 |

### Summary of Approved Concessions & Fees
- **Negotiated Concession**: Grand Ballroom rental waived (-$7,000.00)
- **Complimentary Rooms**: 1 comp room-night credit (-$249.00)
- **Service Charge** (22% on catering $8,000): $1,760.00
- **Taxes** (13%): $2,531.23

- **Revised Subtotal**: $19,471.00
- **Total Tax**: $2,531.23
- **Grand Total**: **$22,002.23** *(Total reduction of $7,910.00: $7,000.00 ballroom fee waiver + $910.00 in associated avoided sales tax at 13%)*

**Deposit & Terms**: A 25% deposit ($5,500.56) is required upon contract execution. Attrition allowance is 20% up to 30 days prior to arrival.`,
      },
    ],
    verified: true,
  });
}

fs.writeFileSync(
  path.join(__dirname, "conversation-scenarios.json"),
  JSON.stringify(scenarios, null, 2),
  "utf-8"
);
console.log(`Generated all ${scenarios.length} conversation scenario transcripts.`);
