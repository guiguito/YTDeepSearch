# Search Query Generation Improvements

## Problems with Original Implementation

### 1. **Too Specific**
- Generated queries like "React JS full course for beginners 2024"
- Too narrow, limits results
- Year-specific queries become outdated

### 2. **Forced Linear Progression**
- Always generated beginner → intermediate → advanced
- Doesn't fit all learning styles or topics
- Users might want different angles, not just progression

### 3. **Direct Search Intent Not Captured**
- If user typed "React hooks tutorial" (specific), it would generate 3 new queries
- Should include the direct query FIRST, then add related ones

### 4. **Queries Too Similar**
- Often generated overlapping queries
- Different wording but same content

## New Implementation

### Key Changes

#### 1. **New Query Categories**
**Before:** `beginner | intermediate | advanced | direct`  
**After:** `direct | foundational | practical | advanced`

- **direct**: User's exact search (when input is already specific)
- **foundational**: Core concepts and fundamentals
- **practical**: Hands-on examples, projects, real-world usage
- **advanced**: Deep dives, edge cases, optimization

#### 2. **Improved Prompt Strategy**

**Query Diversity over Linear Progression:**
```
❌ Old: React beginner → React intermediate → React advanced
✅ New: React tutorial → React project tutorial → React state management
```

**Breadth over Specificity:**
```
❌ Old: "React JS full course for beginners 2024"
✅ New: "React tutorial"
```

**Direct Intent Capture:**
```
Input: "React hooks tutorial"

❌ Old: Generates 3 new queries, ignores user's specific intent
✅ New: 
  1. "React hooks tutorial" (direct - user's exact query)
  2. "React hooks examples" (practical - related content)
```

**Avoid Redundancy:**
```
❌ Old: 
  - React hooks tutorial
  - React hooks guide
  - React hooks explained
  (All say the same thing)

✅ New:
  - React tutorial (fundamentals)
  - React project tutorial (hands-on)
  - React state management (specific aspect)
  (Each explores different angle)
```

### 3. **Better Examples in Prompt**

Added diverse examples showing different scenarios:
- Direct search → include it + related queries
- Broad topic → diverse angles
- Different topics (programming vs photography) to show variety

## Expected Behavior Now

### Scenario 1: Direct Search
**Input:** "React hooks tutorial"  
**Output:**
- ✅ "React hooks tutorial" (direct)
- ✅ "React hooks examples and use cases" (practical)

### Scenario 2: Broad Learning Goal
**Input:** "learn React"  
**Output:**
- ✅ "React tutorial" (foundational - broad)
- ✅ "React project tutorial" (practical - hands-on)
- ✅ "React state management" (advanced - specific aspect)

### Scenario 3: Creative Topic
**Input:** "photography"  
**Output:**
- ✅ "photography basics tutorial" (foundational)
- ✅ "photography composition tips" (practical)

## Benefits

1. **More Relevant Results**
   - Broader queries = more videos to choose from
   - Diverse angles = better coverage

2. **Respects User Intent**
   - Direct searches are preserved
   - Related queries enhance, don't replace

3. **Future-Proof**
   - No year-specific queries
   - Focus on timeless concepts

4. **Better Learning Experience**
   - Different perspectives on the same topic
   - Practical + theoretical balance

## Testing

Try these queries and compare results:

**Test 1: Direct Search**
- Input: "Next.js routing tutorial"
- Expected: Should include exact query + related queries

**Test 2: Broad Goal**
- Input: "learn machine learning"
- Expected: Diverse queries covering different aspects

**Test 3: Creative/Non-Programming**
- Input: "guitar"
- Expected: Practical, varied queries

## Files Changed
- `lib/ai/search-queries.ts` - Complete prompt rewrite + type changes

## Notes
- Still uses Gemini Flash for speed
- Max 3 queries enforced (quality over quantity)
- Fallback to direct search if AI fails
