/**
 * Video package: turns a script + voice + subtitles into an .mp4 and a thumbnail.
 * Built with Remotion (React code that draws each frame) and free stock clips (Pixabay or Pexels).
 */
export { addPhotoDepth, addThumbnailDepth } from "./photo-depth";
export { renderVideo, renderVideoV2, renderThumbnail, makeJobFolder, closeRenderer } from "./render";
export { sharpnessOf, pickFile, findMedia, findPhoto, findCheckedMedia, countSubjectPictures, checkPictures, newsPhotoCheck, stockProviders, visionCheckOn, visionRequests, visionCosts, setPictureChecker, type PictureChecker, stockProvider, type FoundMedia } from "./stock";
export { skipBlack } from "./clip-black";
export { aimPhoto, cutPlaces, goodClipParts, longestGood } from "./clip-parts";
export { prepareIntro, introSettings, introSoundWav } from "./intro";
export * from "./types";
export * from "./v2types";
export * as sfx from "./sfx";
export { prepareV2, lookFor, normaliseLoudness, splitLongShots, cutAtBeat, fastStart, reframeHeld, FAST_UNTIL_MS, planBeat, planPayoffPop, BEAT_MS, cardKind, timeNewsCards, nameSpokenAt, clipProps, pickClipWindows, pickHookWindows, spliceProps, type ClipSegment, type HookWindow, keepClearOf, CHAPTER_MS, type V2Text, type NewsCardInput } from "./v2build";
export { fetchFlag, findCommonsPhoto, pickCommonsPhoto, pickWikipediaPhoto, nameMatches, findNewsPhoto, pickNewsPhotos, findPersonPhotos, findArticlePhoto, pickPersonPhotos, personNameMatches, personLicenceOk, type CommonsPhoto, type NewsPhotoPick } from "./newsmedia";
export { pickThumbnailStyle, splitHeadline, isQuestion, THUMBNAIL_STYLES, type ThumbnailStyle } from "./thumbstyle";
export * from "./cinema";
export { isNepalTopic, nepalQuery, tagsNameSubject } from "./freephotos";
export { namesPlace, placesOfStory, type RightPlace } from "./right-place";
export { checkAndFix, checkTimes, faultText, lookAtVideo, videoCheckMode, withoutFaults, type VideoFault, type VideoCheckResult } from "./video-check";
export { cropHead, cropPhoto, findHead, headShares, matchHeads, type Head } from "./heads";
export { HALF, cutHalf, versusTimes, type Choice } from "./versus";
export { planClipFlow, cutInWindow, paceOf, type CutIn, type FlowShot, type FlowClip, type FlowLine } from "./clip-flow";
