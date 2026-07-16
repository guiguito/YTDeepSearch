# Troubleshooting AI Smart Selection

## "Selected by view count (AI analysis failed)" Message

### What It Means

This message appears when the AI-powered video selection fails and the system falls back to a simpler method - sorting videos by view count and selecting the most popular ones.

### Why It Happens

The AI selection can fail for several reasons:

#### 1. **Empty API Response** (Most Common)
- The Google AI API returns an empty response
- Usually caused by:
  - API rate limiting
  - Temporary API unavailability  
  - API quota exceeded
  - Invalid or expired API key

#### 2. **API Key Issues**
```bash
# Check if your API key is set:
grep GOOGLE_AI_API_KEY .env.local
```

If missing, add to `.env.local`:
```bash
GOOGLE_AI_API_KEY=your_actual_api_key_here
```

#### 3. **Rate Limiting**
- Google AI API has rate limits
- Multiple rapid requests can trigger throttling
- **Solution**: Wait a few seconds between searches

#### 4. **JSON Parsing Errors**
- AI response doesn't match expected format
- Our code attempts to extract JSON even if wrapped in text
- Still fails if response is completely invalid

### Debugging Steps

#### 1. Check the Logs

```bash
# View recent logs
tail -50 /tmp/nextjs-dev.log

# Watch for errors in real-time
tail -f /tmp/nextjs-dev.log | grep -i "error\|empty"
```

Look for:
- `Empty response from AI for smart selection`
- `Error in smart video selection`
- API error messages

#### 2. Verify API Key

```bash
# Test API key directly (replace with your key)
curl -H "Content-Type: application/json" \
  -d '{"contents":[{"parts":[{"text":"Hello"}]}]}' \
  "https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=YOUR_API_KEY"
```

#### 3. Check API Quota

- Visit: https://aistudio.google.com/app/apikey
- Check your API key's usage and quotas
- Free tier: 15 requests/minute, 1500 requests/day

#### 4. Test Smaller Requests

If consistently failing:
- Try searching for simpler topics
- Reduce number of videos analyzed (currently limited to 20)
- The system automatically limits token usage

### Fallback Behavior

When AI selection fails, the system:

1. **Logs the error** to console
2. **Falls back** to view count sorting
3. **Selects top N videos** by popularity
4. **Marks them** with reasoning: "Selected by view count (AI analysis failed)"
5. **Sets default scores**: relevanceScore: 50, qualityScore: 50

### Prevention

#### Use Environment Variables

```bash
# .env.local
GOOGLE_AI_API_KEY=your_key_here
GEMINI_MODEL=gemini-2.5-flash  # or gemini-2.5-pro
```

#### Rate Limit Handling

Add delays between searches:
```javascript
// In your search logic
await new Promise(resolve => setTimeout(resolve, 2000)); // 2 second delay
```

#### Monitor Usage

- Set up monitoring for API calls
- Track success/failure rates
- Alert on consecutive failures

### Recent Changes

**November 9, 2025** - Improved error handling:
- Removed strict JSON format requirement
- Added full response logging
- Better error messages
- More detailed debug output

### Testing After Fixes

1. **Restart the dev server**:
   ```bash
   npm run dev
   ```

2. **Clear browser cache** and refresh

3. **Try a fresh search**:
   - Use a simple topic like "React basics"
   - Wait for AI analysis
   - Check if scores appear

4. **Check logs immediately**:
   ```bash
   tail -50 /tmp/nextjs-dev.log | grep -A 5 "Smart Selection"
   ```

### Success Indicators

When working correctly, you'll see:
- ✨ AI badge on selected videos
- 🎯 Relevance scores (70-100)
- 📈 Quality scores (70-100)  
- Yellow/amber reasoning boxes
- Log message: "AI Smart Selection Response: { hasText: true, ... }"

### Still Not Working?

If you continue seeing fallback selections:

1. **Verify API key is valid**:
   - Generate new key at https://aistudio.google.com/
   - Update `.env.local`
   - Restart server

2. **Check API status**:
   - Visit https://status.cloud.google.com/
   - Look for Gemini API issues

3. **Try a different model**:
   ```bash
   # .env.local
   GEMINI_MODEL=gemini-2.5-pro  # or gemini-flash-latest
   ```

4. **Reduce complexity**:
   - Search simpler topics
   - Fewer videos to analyze
   - Shorter descriptions

5. **Contact support** or check GitHub issues

### Related Files

- `lib/ai/smart-selection.ts` - Main selection logic
- `lib/ai/config.ts` - AI configuration
- `app/api/smart-select/route.ts` - API endpoint
- `.env.local` - Environment variables

### Error Codes Reference

| Error Message | Cause | Solution |
|--------------|-------|----------|
| Empty AI response | API returned nothing | Check API key & quota |
| Failed to parse AI response | Invalid JSON | Check prompt format |
| Invalid response format | Wrong data structure | Update type definitions |
| AI generation failed | API error | Check logs for details |
| Selected by view count | Fallback activated | See above troubleshooting |

---

**Last Updated**: November 9, 2025  
**Status**: Active debugging  
**Known Issues**: Intermittent empty responses from Gemini API
